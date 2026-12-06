import {expect} from "chai";
import {Config, IConfiguration} from "../../src";
import {MemoryFile} from "../../src/files/memory_file";
import {Registry} from "../../src/registry";
import {ForbiddenTypes, ForbiddenTypesConf} from "../../src/rules";
import {Issue} from "../../src/issue";
import {testRule, TestRuleType} from "./_utils";

const tests1 = [
  {abap: "parser error", cnt: 0},
  {abap: "CHECK foo = bar.", cnt: 0},
  {abap: "DATA foo TYPE boolean.", cnt: 0}, // nothing configured
];

testRule(tests1, ForbiddenTypes);

// without dependencies everything outside the error namespace is void, same findings as forbidden_void_type
const tests2: TestRuleType = [
  {abap: "DATA forbidden_foo TYPE datum.", cnt: 1},
  {abap: "TYPES forbidden_foo TYPE datum.", cnt: 1},
  {abap: "DATA forbidden_foo TYPE d.", cnt: 0},
  {abap: `TYPES: BEGIN OF foo,
         component TYPE datum,
       END OF foo.`, cnt: 1},
  {abap: `NEW cl_abapgit_2fa_github_auth( ).`, cnt: 1},
  {abap: `cl_abapgit_2fa_github_auth=>bar( ).`, cnt: 1},
  {abap: `SELECT SINGLE * FROM table_someth INTO @DATA(bar).`, cnt: 1},
  {abap: `TRY. CATCH cx_aff_something. ENDTRY.`, cnt: 1},
  {abap: `DATA properties TYPE if_aff_chko_v1=>ty_main.`, cnt: 1},
  {abap: `CLASS test DEFINITION FINAL.
  PUBLIC SECTION.
    METHODS blah RAISING cx_aff_root.
ENDCLASS.`, cnt: 1},
  {abap: `SELECT SINGLE * FROM zbar INTO @DATA(bar).`, cnt: 0}, // this will be unknown with the default errorNamespace
  // built-in types can be forbidden too
  {abap: "DATA foo TYPE abap_boolean.", cnt: 1},
  {abap: "DATA foo TYPE abap_bool.", cnt: 0},
];

const config2 = new ForbiddenTypesConf();
config2.check = ["^datum$", "^cl_abapgit", "^table_someth$", "^cx_aff_", "^if_aff_", "^abap_boolean$"];
testRule(tests2, ForbiddenTypes, config2);

///////////////

const xml = (serializer: string, values: string) => `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="${serializer}" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>${values}</asx:values>
 </asx:abap>
</abapGit>`;

const dtel = (name: string) => xml("LCL_OBJECT_DTEL", `
   <DD04V>
    <ROLLNAME>${name}</ROLLNAME>
    <DATATYPE>CHAR</DATATYPE>
    <LENG>000001</LENG>
    <OUTPUTLEN>000001</OUTPUTLEN>
   </DD04V>`);

const tabl = (name: string, tabclass: string) => xml("LCL_OBJECT_TABL", `
   <DD02V>
    <TABNAME>${name}</TABNAME>
    <TABCLASS>${tabclass}</TABCLASS>
   </DD02V>
   <DD03P_TABLE>
    <DD03P>
     <FIELDNAME>FIELD</FIELDNAME>
     <ROLLNAME>ZOKAY</ROLLNAME>
     <COMPTYPE>E</COMPTYPE>
    </DD03P>
   </DD03P_TABLE>`);

const ttyp = (name: string) => xml("LCL_OBJECT_TTYP", `
   <DD40V>
    <TYPENAME>${name}</TYPENAME>
    <ROWTYPE>ZOKAY</ROWTYPE>
    <ROWKIND>E</ROWKIND>
    <DATATYPE>CHAR</DATATYPE>
    <ACCESSMODE>T</ACCESSMODE>
    <KEYDEF>D</KEYDEF>
    <KEYKIND>N</KEYKIND>
   </DD40V>`);

const clas = (name: string) => `CLASS ${name} DEFINITION PUBLIC.
  PUBLIC SECTION.
    TYPES boolean TYPE c LENGTH 1.
    CLASS-METHODS run.
ENDCLASS.
CLASS ${name} IMPLEMENTATION.
  METHOD run.
  ENDMETHOD.
ENDCLASS.`;

const intf = (name: string) => `INTERFACE ${name} PUBLIC.
  TYPES ty TYPE i.
ENDINTERFACE.`;

function runKnown(abap: string): readonly Issue[] {
  const conf: IConfiguration = Config.getDefault();
  const raw = conf.get();
  raw.syntax.errorNamespace = ".";
  const reg = new Registry(new Config(JSON.stringify(raw)));
  reg.addFile(new MemoryFile("boolean.dtel.xml", dtel("BOOLEAN")));
  reg.addFile(new MemoryFile("zokay.dtel.xml", dtel("ZOKAY")));
  reg.addFile(new MemoryFile("zstru.tabl.xml", tabl("ZSTRU", "INTTAB")));
  reg.addFile(new MemoryFile("ztable.tabl.xml", tabl("ZTABLE", "TRANSP")));
  reg.addFile(new MemoryFile("zttyp.ttyp.xml", ttyp("ZTTYP")));
  reg.addFile(new MemoryFile("zcl_gui_thing.clas.abap", clas("zcl_gui_thing")));
  reg.addFile(new MemoryFile("zcl_okay.clas.abap", clas("zcl_okay")));
  reg.addFile(new MemoryFile("zif_gui_thing.intf.abap", intf("zif_gui_thing")));
  reg.addFile(new MemoryFile("zfoo.prog.abap", abap));
  reg.parse();

  const rule = new ForbiddenTypes();
  const config = new ForbiddenTypesConf();
  config.check = ["^boolean$", "^zstru$", "^ztable$", "^zttyp$", "^zcl_gui_", "^zif_gui_"];
  rule.setConfig(config);
  return rule.initialize(reg).run(reg.getObject("PROG", "ZFOO")!);
}

// the types are part of the registry, ie. known: forbidden_void_type reports none of these
const tests3: TestRuleType = [
  {abap: "DATA foo TYPE boolean.", cnt: 1},
  {abap: "DATA foo TYPE zokay.", cnt: 0},
  {abap: "DATA foo TYPE c LENGTH 1.", cnt: 0},
  {abap: "TYPES foo TYPE boolean.", cnt: 1},
  {abap: "CONSTANTS foo TYPE boolean VALUE 'X'.", cnt: 1},
  {abap: "DATA foo TYPE REF TO boolean.", cnt: 1},
  {abap: "DATA foo TYPE STANDARD TABLE OF boolean WITH DEFAULT KEY.", cnt: 1},
  {abap: "FIELD-SYMBOLS <foo> TYPE boolean.", cnt: 1},
  {abap: `TYPES: BEGIN OF foo,
         component TYPE boolean,
       END OF foo.`, cnt: 1},
  // signatures
  {abap: `FORM foo USING bar TYPE boolean.
ENDFORM.`, cnt: 1},
  {abap: `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS foo IMPORTING bar TYPE boolean RETURNING VALUE(moo) TYPE zokay.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD foo.
  ENDMETHOD.
ENDCLASS.`, cnt: 1},
  // expressions
  {abap: "DATA(foo) = CONV boolean( 'X' ).", cnt: 1},
  {abap: `DATA foo TYPE REF TO data.
CREATE DATA foo TYPE boolean.`, cnt: 1},
  // structures, tables and table types
  {abap: "DATA foo TYPE zstru.", cnt: 1},
  {abap: "DATA foo TYPE zstru-field.", cnt: 1},
  {abap: "DATA foo TYPE zttyp.", cnt: 1},
  {abap: "DATA foo TYPE ztable.", cnt: 1},
  {abap: "SELECT SINGLE * FROM ztable INTO @DATA(foo).", cnt: 1},
  // classes and interfaces
  {abap: "DATA foo TYPE REF TO zcl_gui_thing.", cnt: 1},
  {abap: "zcl_gui_thing=>run( ).", cnt: 1},
  {abap: "DATA foo TYPE REF TO zif_gui_thing.", cnt: 1},
  {abap: "DATA foo TYPE zif_gui_thing=>ty.", cnt: 1},
  {abap: "DATA(foo) = NEW zcl_gui_thing( ).", cnt: 1},
  {abap: `TRY.
  CATCH zcl_gui_thing.
ENDTRY.`, cnt: 1},
  {abap: "DATA foo TYPE REF TO zcl_okay.", cnt: 0},
  {abap: "zcl_okay=>run( ).", cnt: 0},
  // two on one line are two findings
  {abap: "DATA foo TYPE boolean. DATA bar TYPE boolean.", cnt: 2},
  // a type of the same name declared locally or in a class is not the global one
  {abap: `TYPES boolean TYPE c LENGTH 1.
DATA foo TYPE boolean.`, cnt: 0},
  {abap: "DATA foo TYPE zcl_okay=>boolean.", cnt: 0},
  {abap: `CLASS zcl_gui_local DEFINITION.
ENDCLASS.
CLASS zcl_gui_local IMPLEMENTATION.
ENDCLASS.
DATA foo TYPE REF TO zcl_gui_local.`, cnt: 0},
  // LIKE names data, not a type
  {abap: `DATA foo TYPE zokay.
DATA bar LIKE foo.`, cnt: 0},
  // comments and literals are not references
  {abap: `* TYPE boolean
DATA foo TYPE string. " boolean
foo = 'TYPE boolean'.`, cnt: 0},
];

describe("test forbidden_types rule, known types", () => {
  for (const test of tests3) {
    it("\"" + test.abap + "\" should have " + test.cnt + " issue(s)", () => {
      const issues = runKnown(test.abap);
      expect(issues.length).to.equal(test.cnt);
      for (const issue of issues) {
        expect(issue.getKey()).to.equal("forbidden_types");
        expect(issue.getFilename()).to.equal("zfoo.prog.abap");
      }
    });
  }

  it("names the type in upper case", () => {
    const issues = runKnown("DATA foo TYPE boolean.");
    expect(issues[0].getMessage()).to.equal("Forbidden type: BOOLEAN");
    expect(issues[0].getStart().getRow()).to.equal(1);
    expect(issues[0].getStart().getCol()).to.equal(15);
  });
});
