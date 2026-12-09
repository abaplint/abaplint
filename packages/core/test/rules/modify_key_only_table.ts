import {expect} from "chai";
import {MemoryFile} from "../../src/files/memory_file";
import {Registry} from "../../src/registry";
import {ModifyKeyOnlyTable} from "../../src/rules";

type Field = {name: string, key: boolean, include?: string};

function tabl(name: string, fields: Field[], category = "TRANSP", sqltab?: string): MemoryFile {
  const rows = fields.map(f => f.include !== undefined
    ? `    <DD03P>
     <FIELDNAME>.INCLUDE</FIELDNAME>${f.key ? "\n     <KEYFLAG>X</KEYFLAG>" : ""}
     <PRECFIELD>${f.include}</PRECFIELD>
     <MASK>      S</MASK>
     <COMPTYPE>S</COMPTYPE>
    </DD03P>`
    : `    <DD03P>
     <FIELDNAME>${f.name}</FIELDNAME>${f.key ? "\n     <KEYFLAG>X</KEYFLAG>" : ""}
     <INTTYPE>C</INTTYPE>
     <INTLEN>000020</INTLEN>
     <DATATYPE>CHAR</DATATYPE>
     <LENG>000010</LENG>
     <MASK>  CHAR</MASK>
    </DD03P>`).join("\n");
  const xml = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_TABL" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD02V>
    <TABNAME>${name.toUpperCase()}</TABNAME>
    <DDLANGUAGE>E</DDLANGUAGE>
    <TABCLASS>${category}</TABCLASS>${sqltab ? "\n    <SQLTAB>" + sqltab.toUpperCase() + "</SQLTAB>" : ""}
    <CONTFLAG>A</CONTFLAG>
   </DD02V>
   <DD03P_TABLE>
${rows}
   </DD03P_TABLE>
  </asx:values>
 </asx:abap>
</abapGit>`;
  return new MemoryFile(`${name.toLowerCase()}.tabl.xml`, xml);
}

const keyOnly = tabl("zkeyonly", [{name: "MANDT", key: true}, {name: "ID", key: true}, {name: "UNAME", key: true}]);
const withData = tabl("zwithdata", [{name: "MANDT", key: true}, {name: "ID", key: true}, {name: "TEXT", key: false}]);

async function run(abap: string, ...tables: MemoryFile[]) {
  const reg = new Registry().addFiles([new MemoryFile("zfoo.prog.abap", abap), ...tables]);
  await reg.parseAsync();
  const prog = reg.getObject("PROG", "ZFOO")!;
  return new ModifyKeyOnlyTable().initialize(reg).run(prog);
}

describe("Rule: modify_key_only_table", () => {

  it("MODIFY FROM a work area, all fields key", async () => {
    const issues = await run(`DATA ls_row TYPE zkeyonly.
MODIFY zkeyonly FROM ls_row.`, keyOnly);
    expect(issues.map(i => i.getMessage())).to.deep.equal([
      "Table ZKEYONLY contains only key fields. Entries can be inserted, but not modified"]);
  });

  it("MODIFY FROM TABLE, strict syntax", async () => {
    const issues = await run(`DATA lt_rows TYPE STANDARD TABLE OF zkeyonly WITH DEFAULT KEY.
MODIFY zkeyonly FROM TABLE @lt_rows.`, keyOnly);
    expect(issues.length).to.equal(1);
  });

  it("an include marked as key", async () => {
    const struc = tabl("zkeys", [{name: "ID", key: false}, {name: "UNAME", key: false}], "INTTAB");
    const table = tabl("zinc", [{name: "MANDT", key: true}, {name: "", key: true, include: "ZKEYS"}]);
    const issues = await run(`DATA ls_row TYPE zinc.
MODIFY zinc FROM ls_row.`, table, struc);
    expect(issues.length).to.equal(1);
  });

  it("a table with a non-key field", async () => {
    const issues = await run(`DATA ls_row TYPE zwithdata.
MODIFY zwithdata FROM ls_row.`, withData);
    expect(issues.length).to.equal(0);
  });

  it("an include not marked as key", async () => {
    const struc = tabl("zdata", [{name: "TEXT", key: false}], "INTTAB");
    const table = tabl("zinc2", [{name: "MANDT", key: true}, {name: "ID", key: true}, {name: "", key: false, include: "ZDATA"}]);
    const issues = await run(`DATA ls_row TYPE zinc2.
MODIFY zinc2 FROM ls_row.`, table, struc);
    expect(issues.length).to.equal(0);
  });

  it("an append structure adds non-key fields", async () => {
    const append = tabl("zappend", [{name: "ZZTEXT", key: false}], "APPEND", "zkeyonly");
    const issues = await run(`DATA ls_row TYPE zkeyonly.
MODIFY zkeyonly FROM ls_row.`, keyOnly, append);
    expect(issues.length).to.equal(0);
  });

  it("INSERT and DELETE are fine", async () => {
    const issues = await run(`DATA ls_row TYPE zkeyonly.
INSERT zkeyonly FROM ls_row.
DELETE zkeyonly FROM ls_row.`, keyOnly);
    expect(issues.length).to.equal(0);
  });

  it("UPDATE is not checked", async () => {
    const issues = await run(`DATA ls_row TYPE zkeyonly.
UPDATE zkeyonly FROM ls_row.`, keyOnly);
    expect(issues.length).to.equal(0);
  });

  it("a dynamic table name", async () => {
    const issues = await run(`DATA ls_row TYPE zkeyonly.
DATA lv_name TYPE string VALUE 'ZKEYONLY'.
MODIFY (lv_name) FROM ls_row.`, keyOnly);
    expect(issues.length).to.equal(0);
  });

  it("an unknown table", async () => {
    const issues = await run(`DATA ls_row TYPE c LENGTH 10.
MODIFY zunknown FROM ls_row.`);
    expect(issues.length).to.equal(0);
  });

  it("an internal table of the same name", async () => {
    const issues = await run(`DATA zkeyonly TYPE STANDARD TABLE OF zkeyonly WITH DEFAULT KEY.
DATA ls_row TYPE zkeyonly.
MODIFY zkeyonly FROM ls_row INDEX 1.`, keyOnly);
    expect(issues.length).to.equal(0);
  });

});
