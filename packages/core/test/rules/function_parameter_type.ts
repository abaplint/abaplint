import {expect} from "chai";
import {FunctionParameterType} from "../../src/rules";
import {Registry} from "../../src/registry";
import {MemoryFile} from "../../src/files/memory_file";
import {SyntaxLogic} from "../../src/abap/5_syntax/syntax";
import {ABAPObject} from "../../src/objects/_abap_object";

// Z_SET: IV_NAME TYPE zchar30, IV_KEY LIKE ztab-field1 (CHAR 20), IV_TEXT TYPE string,
// IV_ANY untyped, IV_C TYPE c, IV_VOID TYPE char30 (not in the registry),
// EV_NAME and CV_NAME TYPE zchar30
const fugr = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_FUGR" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <AREAT>test</AREAT>
   <FUNCTIONS>
    <item>
     <FUNCNAME>Z_SET</FUNCNAME>
     <SHORT_TEXT>test</SHORT_TEXT>
     <IMPORT>
      <RSIMP><PARAMETER>IV_NAME</PARAMETER><TYP>ZCHAR30</TYP><OPTIONAL>X</OPTIONAL></RSIMP>
      <RSIMP><PARAMETER>IV_KEY</PARAMETER><DBFIELD>ZTAB-FIELD1</DBFIELD><OPTIONAL>X</OPTIONAL></RSIMP>
      <RSIMP><PARAMETER>IV_TEXT</PARAMETER><TYP>STRING</TYP><OPTIONAL>X</OPTIONAL></RSIMP>
      <RSIMP><PARAMETER>IV_ANY</PARAMETER><OPTIONAL>X</OPTIONAL></RSIMP>
      <RSIMP><PARAMETER>IV_C</PARAMETER><TYP>C</TYP><OPTIONAL>X</OPTIONAL></RSIMP>
      <RSIMP><PARAMETER>IV_VOID</PARAMETER><TYP>CHAR30</TYP><OPTIONAL>X</OPTIONAL></RSIMP>
     </IMPORT>
     <CHANGING>
      <RSCHA><PARAMETER>CV_NAME</PARAMETER><TYP>ZCHAR30</TYP><OPTIONAL>X</OPTIONAL></RSCHA>
     </CHANGING>
     <EXPORT>
      <RSEXP><PARAMETER>EV_NAME</PARAMETER><TYP>ZCHAR30</TYP></RSEXP>
     </EXPORT>
    </item>
   </FUNCTIONS>
  </asx:values>
 </asx:abap>
</abapGit>`;

const dtel = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_DTEL" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD04V>
    <ROLLNAME>ZCHAR30</ROLLNAME>
    <DATATYPE>CHAR</DATATYPE>
    <LENG>000030</LENG>
   </DD04V>
  </asx:values>
 </asx:abap>
</abapGit>`;

const ztab = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_TABL" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD02V>
    <TABNAME>ZTAB</TABNAME>
    <DDLANGUAGE>E</DDLANGUAGE>
    <TABCLASS>TRANSP</TABCLASS>
    <DDTEXT>transparent table</DDTEXT>
    <CONTFLAG>A</CONTFLAG>
   </DD02V>
   <DD03P_TABLE>
    <DD03P>
     <TABNAME>ZTAB</TABNAME>
     <FIELDNAME>FIELD1</FIELDNAME>
     <DDLANGUAGE>E</DDLANGUAGE>
     <POSITION>0001</POSITION>
     <KEYFLAG>X</KEYFLAG>
     <ADMINFIELD>0</ADMINFIELD>
     <INTTYPE>C</INTTYPE>
     <INTLEN>000040</INTLEN>
     <NOTNULL>X</NOTNULL>
     <DATATYPE>CHAR</DATATYPE>
     <LENG>000020</LENG>
     <MASK>  CHAR</MASK>
    </DD03P>
   </DD03P_TABLE>
  </asx:values>
 </asx:abap>
</abapGit>`;

async function findIssues(abap: string): Promise<string[]> {
  const reg = new Registry();
  reg.addFile(new MemoryFile("zfoobar.prog.abap", abap));
  reg.addFile(new MemoryFile("zset.fugr.xml", fugr));
  reg.addFile(new MemoryFile("zchar30.dtel.xml", dtel));
  reg.addFile(new MemoryFile("ztab.tabl.xml", ztab));
  await reg.parseAsync();
  const prog = reg.getFirstObject()! as ABAPObject;
  // the rule is silent on syntax errors, so make sure the input is valid
  expect(new SyntaxLogic(reg, prog).run().issues.map(i => i.getMessage())).to.deep.equal([]);
  return new FunctionParameterType().initialize(reg).run(prog).map(i => i.getMessage());
}

describe("Rule: function_parameter_type", () => {

  it("error, exporting a string to a CHAR 30 parameter", async () => {
    const abap = `
DATA lv_string TYPE string.
CALL FUNCTION 'Z_SET' EXPORTING iv_name = lv_string.`;
    expect(await findIssues(abap)).to.deep.equal(["Function module parameter type not compatible, IV_NAME"]);
  });

  it("error, exporting a field of the wrong length", async () => {
    const abap = `
DATA lv_short TYPE c LENGTH 20.
DATA lv_long TYPE c LENGTH 250.
CALL FUNCTION 'Z_SET' EXPORTING iv_name = lv_short iv_key = lv_long.`;
    expect(await findIssues(abap)).to.deep.equal([
      "Function module parameter type not compatible, IV_NAME",
      "Function module parameter type not compatible, IV_KEY"]);
  });

  it("error, exporting a text field to a STRING parameter", async () => {
    const abap = `
DATA lv_name TYPE zchar30.
CALL FUNCTION 'Z_SET' EXPORTING iv_text = lv_name.`;
    expect(await findIssues(abap)).to.deep.equal(["Function module parameter type not compatible, IV_TEXT"]);
  });

  it("error, importing and changing a string from a CHAR 30 parameter", async () => {
    const abap = `
DATA lv_string TYPE string.
CALL FUNCTION 'Z_SET' IMPORTING ev_name = lv_string CHANGING cv_name = lv_string.`;
    expect(await findIssues(abap)).to.deep.equal([
      "Function module parameter type not compatible, EV_NAME",
      "Function module parameter type not compatible, CV_NAME"]);
  });

  it("ok, parameters of compatible types and literals", async () => {
    const abap = `
DATA lv_name TYPE zchar30.
DATA lv_c30 TYPE c LENGTH 30.
DATA lv_key TYPE ztab-field1.
DATA lv_string TYPE string.
CALL FUNCTION 'Z_SET'
  EXPORTING
    iv_name = lv_c30
    iv_key  = lv_key
    iv_text = lv_string
  IMPORTING
    ev_name = lv_name
  CHANGING
    cv_name = lv_c30.
CALL FUNCTION 'z_set' EXPORTING iv_name = 'ABC' iv_key = 'KEY' iv_text = 'text'.`;
    expect(await findIssues(abap)).to.deep.equal([]);
  });

  it("ok, parameters typed generically or with a void type are not checked", async () => {
    const abap = `
DATA lv_string TYPE string.
CALL FUNCTION 'Z_SET' EXPORTING iv_any = lv_string iv_c = lv_string iv_void = lv_string.`;
    expect(await findIssues(abap)).to.deep.equal([]);
  });

  it("ok, not checked when unknown, called by a variable, remote or in a task, or a reference", async () => {
    const abap = `
DATA lv_string TYPE string.
DATA lv_ref TYPE REF TO zchar30.
CONSTANTS lc_name TYPE c LENGTH 30 VALUE 'Z_SET'.
CALL FUNCTION 'BAPI_SOMETHING' EXPORTING iv_name = lv_string.
CALL FUNCTION lc_name EXPORTING iv_name = lv_string.
CALL FUNCTION 'Z_SET' DESTINATION 'NONE' EXPORTING iv_name = lv_string.
CALL FUNCTION 'Z_SET' IN UPDATE TASK EXPORTING iv_name = lv_string.
CALL FUNCTION 'Z_SET' STARTING NEW TASK 'T1' EXPORTING iv_name = lv_string.
CALL FUNCTION 'Z_SET' IN BACKGROUND TASK EXPORTING iv_name = lv_string.
CALL FUNCTION 'Z_SET' EXPORTING iv_name = lv_ref.`;
    expect(await findIssues(abap)).to.deep.equal([]);
  });

});
