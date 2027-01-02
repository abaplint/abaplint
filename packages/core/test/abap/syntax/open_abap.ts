import {expect} from "chai";
import {Config} from "../../../src/config";
import {MemoryFile} from "../../../src/files/memory_file";
import {Registry} from "../../../src/registry";
import {Version} from "../../../src/version";
import {ABAPObject} from "../../../src/objects/_abap_object";
import {SyntaxLogic} from "../../../src/abap/5_syntax/syntax";
import {ISpaghettiScopeNode} from "../../../src/abap/5_syntax/_spaghetti_scope";
import {AbstractType} from "../../../src/abap/types/basic/_abstract_type";
import {CharacterType, IntegerType, StructureType, TableType, VoidType} from "../../../src/abap/types/basic";

function field(name: string, datatype: string, length: number, key = false): string {
  return `<DD03P>
    <FIELDNAME>${name}</FIELDNAME>
    ${key ? "<KEYFLAG>X</KEYFLAG>" : ""}
    <ADMINFIELD>0</ADMINFIELD>
    <DATATYPE>${datatype}</DATATYPE>
    <LENG>${length.toString().padStart(6, "0")}</LENG>
  </DD03P>`;
}

function table(name: string, fields: string[]): string {
  return `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_TABL" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD02V>
    <TABNAME>${name}</TABNAME>
    <DDLANGUAGE>E</DDLANGUAGE>
    <TABCLASS>TRANSP</TABCLASS>
   </DD02V>
   <DD03P_TABLE>${fields.join("\n")}</DD03P_TABLE>
  </asx:values>
 </asx:abap>
</abapGit>`;
}

const dictionary = [
  new MemoryFile("zorder.tabl.xml", table("ZORDER", [
    field("MANDT", "CLNT", 3, true),
    field("ID", "CHAR", 10, true),
    field("STATUS", "CHAR", 1),
    field("QTY1", "INT4", 10),
    field("QTY2", "INT4", 10)])),
  new MemoryFile("zstatus.tabl.xml", table("ZSTATUS", [
    field("MANDT", "CLNT", 3, true),
    field("STATUS", "CHAR", 1, true),
    field("DESCR", "CHAR", 20)])),
  new MemoryFile("zi_order.ddls.asddls", `define view entity ZI_Order as select from zorder
  association [0..1] to ZI_Status as _Status on _Status.Status = $projection.Status
{ key id as Id, status as Status, _Status }`),
  new MemoryFile("zi_status.ddls.asddls", `define view entity ZI_Status as select from zstatus
{ key status as Status, descr as Descr }`),
];

function describeType(type: AbstractType | undefined): string {
  if (type instanceof TableType) {
    return "table of " + describeType(type.getRowType());
  } else if (type instanceof StructureType) {
    return "{" + type.getComponents().map(c => c.name.toLowerCase() + ": " + describeType(c.type)).join(", ") + "}";
  } else if (type instanceof CharacterType) {
    return "c" + type.getLength();
  } else if (type instanceof IntegerType) {
    return "i";
  } else if (type instanceof VoidType) {
    return "void";
  }
  return type?.constructor.name || "not found";
}

function findVariable(node: ISpaghettiScopeNode, name: string): AbstractType | undefined {
  const found = node.getData().vars[name.toUpperCase()];
  if (found) {
    return found.getType();
  }
  for (const child of node.getChildren()) {
    const type = findVariable(child, name);
    if (type) {
      return type;
    }
  }
  return undefined;
}

/** no parser errors, no syntax errors, and returns the description of the type of the variable */
function check(abap: string, name?: string): string {
  const config = Config.getDefault().get();
  config.syntax.version = Version.OpenABAP;
  config.syntax.errorNamespace = "^(Z|LCL_|LCX_|TY_|TT_)";
  const reg = new Registry(new Config(JSON.stringify(config)));
  reg.addFiles([...dictionary, new MemoryFile("zfoobar.prog.abap", abap)]);
  reg.parse();

  const parserErrors = reg.findIssues().filter(i => i.getKey() === "parser_error" || i.getKey() === "structure" || i.getKey() === "check_syntax");
  expect(parserErrors.map(i => i.getMessage())).to.deep.equal([]);

  const syntax = new SyntaxLogic(reg, reg.getObject("PROG", "ZFOOBAR") as ABAPObject).run();
  expect(syntax.issues.map(i => i.getMessage())).to.deep.equal([]);
  return name === undefined ? "" : describeType(findVariable(syntax.spaghetti.getTop(), name));
}

const types = `
TYPES: BEGIN OF ty_s,
         a TYPE c LENGTH 2,
         b TYPE c LENGTH 1,
       END OF ty_s.
TYPES: BEGIN OF ty_t,
         k TYPE c LENGTH 2,
         b TYPE c LENGTH 1,
       END OF ty_t.
TYPES tt_t TYPE SORTED TABLE OF ty_t WITH UNIQUE KEY k.
DATA lt_s TYPE STANDARD TABLE OF ty_s WITH DEFAULT KEY.
`;

const paging = `
DATA lv_top TYPE i.
DATA lv_skip TYPE i.
`;

// "void": the type of the column is not derived by the syntax check, this is the same for all releases
const tests: {title: string, abap: string, name: string, type: string}[] = [
  {title: "IS INITIAL", name: "lt_a", type: "table of {id: c10}",
    abap: `SELECT id FROM zorder WHERE status IS INITIAL INTO TABLE @DATA(lt_a).`},
  {title: "IS NOT INITIAL, joined", name: "lt_b", type: "table of {id: c10}",
    abap: `SELECT a~id FROM zorder AS a INNER JOIN zstatus AS b ON b~status = a~status
  WHERE b~descr IS NOT INITIAL INTO TABLE @DATA(lt_b).`},
  {title: "SUM of CASE", name: "lt_a", type: "table of {status: c1, cnt: i}",
    abap: `SELECT status, SUM( CASE WHEN qty1 = 1 THEN 1 ELSE 0 END ) AS cnt FROM zorder
  GROUP BY status INTO TABLE @DATA(lt_a).`},
  {title: "COUNT of CASE", name: "lt_b", type: "table of {cnt: Integer8Type}",
    abap: `SELECT COUNT( CASE WHEN status = 'A' THEN 'A' END ) AS cnt FROM zorder INTO TABLE @DATA(lt_b).`},
  {title: "SUM of arithmetic", name: "lt_c", type: "table of {status: c1, total: i}",
    abap: `SELECT status, SUM( qty1 + qty2 ) AS total FROM zorder GROUP BY status INTO TABLE @DATA(lt_c).`},
  {title: "path in field list and WHERE", name: "lt_a", type: "void",
    abap: `SELECT Id, \\_Status-Descr FROM ZI_Order WHERE \\_Status-Status = 'A' INTO TABLE @DATA(lt_a).`},
  {title: "path with alias prefix", name: "lt_b", type: "table of {id: c10, descr: void}",
    abap: `SELECT o~Id, o~\\_Status-Descr AS Descr FROM ZI_Order AS o INTO TABLE @DATA(lt_b).`},
  {title: "path in FIELDS", name: "lv_c", type: "void",
    abap: `SELECT SINGLE FROM ZI_Order FIELDS \\_Status-Descr WHERE Id = '1' INTO @DATA(lv_c).`},
  {title: "path as data source", name: "lt_d", type: "table of {status: c1}",
    abap: `SELECT Status FROM ZI_Order\\_Status AS s INTO TABLE @DATA(lt_d).`},
  {title: "UP TO and OFFSET", name: "lt_a", type: "table of {id: c10}",
    abap: paging + `SELECT id FROM zorder ORDER BY id INTO TABLE @DATA(lt_a) UP TO @lv_top ROWS OFFSET @lv_skip.`},
  {title: "OFFSET and UP TO", name: "lt_b", type: "table of {id: c10}",
    abap: paging + `SELECT id FROM zorder ORDER BY id INTO TABLE @DATA(lt_b) OFFSET @lv_skip UP TO @lv_top ROWS.`},
  {title: "WITH PRIVILEGED ACCESS", name: "lt_a", type: "table of {id: c10}",
    abap: `SELECT Id FROM ZI_Order WITH PRIVILEGED ACCESS WHERE Status = 'A' INTO TABLE @DATA(lt_a).`},
  {title: "CORRESPONDING DISCARDING DUPLICATES", name: "lt_t", type: "table of {k: c2, b: c1}",
    abap: types + `DATA(lt_t) = CORRESPONDING tt_t( lt_s DISCARDING DUPLICATES MAPPING k = a ).`},
  {title: "CORRESPONDING MAPPING DEFAULT", name: "lt_new", type: "table of {k: c2, b: c1}",
    abap: types + `DATA lt_t TYPE STANDARD TABLE OF ty_t WITH DEFAULT KEY.
lt_t = CORRESPONDING #( BASE ( lt_t ) lt_s MAPPING b = DEFAULT 'C' ).
DATA(lt_new) = CORRESPONDING tt_t( lt_s MAPPING k = a b = DEFAULT 'C' ).`},
  {title: "USING ALL CLIENTS", name: "lt_a", type: "table of {mandt: c3, id: c10, status: c1, qty1: i, qty2: i}",
    abap: `SELECT * FROM zorder USING ALL CLIENTS WHERE status = 'A' INTO TABLE @DATA(lt_a).`},
  {title: "WITH", name: "lt_a", type: "void",
    abap: `WITH +a AS ( SELECT id, status FROM zorder WHERE qty1 > 0 )
  SELECT id FROM +a WHERE status = 'A' INTO TABLE @DATA(lt_a).`},
  {title: "WITH, loop", name: "ls_a", type: "void",
    abap: `WITH +a AS ( SELECT id, status FROM zorder WHERE qty1 > 0 )
  SELECT id FROM +a WHERE status = 'A' INTO @DATA(ls_a).
  WRITE ls_a-id.
ENDWITH.`},
];

describe("syntax, newer syntax supported by open-abap", () => {
  for (const t of tests) {
    it(t.title, () => {
      expect(check(t.abap, t.name)).to.equal(t.type);
    });
  }

  it("RAISE EXCEPTION USING MESSAGE", () => {
    check(`
CLASS cx_root DEFINITION ABSTRACT.
ENDCLASS.
CLASS cx_root IMPLEMENTATION.
ENDCLASS.
CLASS cx_static_check DEFINITION INHERITING FROM cx_root ABSTRACT.
ENDCLASS.
CLASS cx_static_check IMPLEMENTATION.
ENDCLASS.
CLASS lcx_error DEFINITION INHERITING FROM cx_static_check.
  PUBLIC SECTION.
    INTERFACES if_t100_message.
    INTERFACES if_t100_dyn_msg.
ENDCLASS.
CLASS lcx_error IMPLEMENTATION.
ENDCLASS.
START-OF-SELECTION.
  RAISE EXCEPTION TYPE lcx_error USING MESSAGE.`);
  });

  it("FOR SCALAR FUNCTION, the implementation finds its definition", () => {
    check(`
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    INTERFACES if_amdp_marker_hdb.
    CLASS-METHODS calc FOR SCALAR FUNCTION zsf_calc.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD calc BY DATABASE FUNCTION FOR HDB LANGUAGE SQLSCRIPT OPTIONS READ-ONLY.
    result = 1;
  ENDMETHOD.
ENDCLASS.`);
  });
});
