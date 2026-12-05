import {expect} from "chai";
import {MemoryFile} from "../../src/files/memory_file";
import {Registry} from "../../src/registry";
import {NoMandtInDatabaseOperations} from "../../src/rules";
import {testRule} from "./_utils";

const tests = [
  {abap: "SELECT * FROM zfoo INTO TABLE @DATA(rows).", cnt: 0},
  {abap: "SELECT * FROM zfoo WHERE id = @id INTO TABLE @DATA(rows).", cnt: 0},
  {abap: "SELECT mandt FROM zfoo INTO TABLE @DATA(clients).", cnt: 0},
  {abap: "SELECT * FROM zfoo WHERE mandt = @sy-mandt INTO TABLE @DATA(rows).", cnt: 1},
  {abap: "SELECT * FROM zfoo AS foo WHERE foo~mandt = @sy-mandt INTO TABLE @DATA(rows).", cnt: 1},
  {abap: `SELECT * FROM zfoo AS foo
    INNER JOIN zbar AS bar ON bar~mandt = foo~mandt AND bar~id = foo~id
    INTO TABLE @DATA(rows).`, cnt: 1},
  {abap: `SELECT * FROM zfoo AS foo
    INNER JOIN zbar AS bar ON bar~id = foo~id
    INTO TABLE @DATA(rows).`, cnt: 0},
  {abap: "SELECT * FROM zfoo WHERE id = @mandt INTO TABLE @DATA(rows).", cnt: 0},
  {abap: "SELECT * FROM zfoo CLIENT SPECIFIED INTO TABLE @DATA(rows).", cnt: 1},
  {abap: "SELECT * FROM zfoo USING CLIENT @client INTO TABLE @DATA(rows).", cnt: 1},
  {abap: "SELECT * FROM zfoo USING ALL CLIENTS INTO TABLE @DATA(rows).", cnt: 1},
  {abap: "UPDATE zfoo SET name = @name WHERE mandt = @sy-mandt.", cnt: 1},
  {abap: "DELETE FROM zfoo CLIENT SPECIFIED WHERE id = @id.", cnt: 1},
  {abap: "INSERT zfoo CLIENT SPECIFIED FROM @row.", cnt: 1},
  {abap: "MODIFY zfoo CLIENT SPECIFIED FROM @row.", cnt: 1},
  {abap: "IF mandt = sy-mandt. ENDIF.", cnt: 0},

  // T000 is client independent, MANDT is an ordinary field
  {abap: "SELECT SINGLE logsys FROM t000 WHERE mandt = @sy-mandt INTO @DATA(lv).", cnt: 0},
  {abap: "SELECT SINGLE logsys FROM t000 AS t WHERE t~mandt = @sy-mandt INTO @DATA(lv).", cnt: 0},
  {abap: "UPDATE t000 SET logsys = @lv WHERE mandt = @sy-mandt.", cnt: 0},
  {abap: `SELECT * FROM zfoo AS foo
    INNER JOIN t000 AS t ON t~logsys = foo~logsys
    WHERE t~mandt = @sy-mandt
    INTO TABLE @DATA(rows).`, cnt: 0},
  {abap: `SELECT * FROM zfoo AS foo
    INNER JOIN t000 AS t ON t~logsys = foo~logsys
    WHERE foo~mandt = @sy-mandt
    INTO TABLE @DATA(rows).`, cnt: 1},
  {abap: `SELECT * FROM zfoo
    INNER JOIN t000 ON t000~logsys = zfoo~logsys
    WHERE zfoo~mandt = @sy-mandt
    INTO TABLE @DATA(rows).`, cnt: 1},
  {abap: `SELECT * FROM zfoo AS foo
    INNER JOIN t000 AS t ON t~logsys = foo~logsys
    WHERE mandt = @sy-mandt
    INTO TABLE @DATA(rows).`, cnt: 1},
  {abap: "SELECT * FROM t000 CLIENT SPECIFIED INTO TABLE @DATA(rows).", cnt: 1},

  // host expressions in SQL function arguments are not columns
  {abap: `SELECT carrid FROM sflight
    WHERE tstmp_to_dats( tstmp = fldate, tzone = @lv_tzone, client = @sy-mandt,
                         on_error = @sql_tstmp_to_dats=>set_to_null ) = @sy-datum
    INTO TABLE @DATA(lt).`, cnt: 0},
  {abap: "SELECT carrid FROM sflight WHERE carrid = @sy-mandt INTO TABLE @DATA(lt).", cnt: 0},
];

testRule(tests, NoMandtInDatabaseOperations);

function table(name: string, opts: {clidep: boolean, firstKey: string, datatype?: string, rollname?: string}): MemoryFile {
  const firstKeyType = opts.rollname !== undefined
    ? `<ROLLNAME>${opts.rollname}</ROLLNAME>
     <COMPTYPE>E</COMPTYPE>`
    : `<DATATYPE>${opts.datatype}</DATATYPE>
     <LENG>000003</LENG>`;
  const xml = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_TABL" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD02V>
    <TABNAME>${name.toUpperCase()}</TABNAME>
    <DDLANGUAGE>E</DDLANGUAGE>
    <TABCLASS>TRANSP</TABCLASS>${opts.clidep ? "\n    <CLIDEP>X</CLIDEP>" : ""}
    <CONTFLAG>A</CONTFLAG>
   </DD02V>
   <DD03P_TABLE>
    <DD03P>
     <FIELDNAME>${opts.firstKey}</FIELDNAME>
     <KEYFLAG>X</KEYFLAG>
     ${firstKeyType}
    </DD03P>
    <DD03P>
     <FIELDNAME>MANDT</FIELDNAME>
     <DATATYPE>CHAR</DATATYPE>
     <LENG>000003</LENG>
    </DD03P>
   </DD03P_TABLE>
  </asx:values>
 </asx:abap>
</abapGit>`;
  return new MemoryFile(`${name.toLowerCase()}.tabl.xml`, xml);
}

describe("Rule: no_mandt_in_database_operations, tables in the registry", () => {
  const abap = "SELECT * FROM ztab WHERE mandt = @sy-mandt INTO TABLE @DATA(rows).";

  async function run(tabl: MemoryFile) {
    const reg = new Registry().addFiles([new MemoryFile("zfoo.prog.abap", abap), tabl]);
    await reg.parseAsync();
    const prog = reg.getFirstObject()!;
    expect(prog.getType()).to.equal("PROG");
    return new NoMandtInDatabaseOperations().initialize(reg).run(prog);
  }

  it("reports, client dependent via CLIDEP", async () => {
    expect((await run(table("ztab", {clidep: true, firstKey: "ID", datatype: "CHAR"}))).length).to.equal(1);
  });

  it("reports, first key field has type CLNT", async () => {
    expect((await run(table("ztab", {clidep: false, firstKey: "CLIENT", datatype: "CLNT"}))).length).to.equal(1);
  });

  it("reports, first key field typed with data element MANDT", async () => {
    expect((await run(table("ztab", {clidep: false, firstKey: "CLIENT", rollname: "MANDT"}))).length).to.equal(1);
  });

  it("reports, first key field typed with an unknown data element", async () => {
    expect((await run(table("ztab", {clidep: false, firstKey: "ID", rollname: "ZUNKNOWN"}))).length).to.equal(1);
  });

  it("no issue, client independent, MANDT is an ordinary field", async () => {
    expect((await run(table("ztab", {clidep: false, firstKey: "ID", datatype: "CHAR"}))).length).to.equal(0);
  });
});
