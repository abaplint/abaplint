import {expect} from "chai";
import {Registry} from "../../../src/registry";
import {SyntaxLogic} from "../../../src/abap/5_syntax/syntax";
import {Issue} from "../../../src/issue";
import {Config} from "../../../src/config";
import {IRegistry} from "../../../src/_iregistry";
import {getABAPObjects} from "../../get_abap";
import {LanguageVersion, Release, ReleaseName, ABAPRelease} from "../../../src/version";
import {MemoryFile} from "../../../src/files/memory_file";
import {applyEditSingle} from "../../../src/edit_helper";
import {IReference, ReferenceType} from "../../../src/abap/5_syntax/_reference";
import {tabl_t100xml} from "../../rules/sql_value_conversion";
import {TypedIdentifier} from "../../../src/abap/types/_typed_identifier";
import {CharacterType, DataReference, DecFloat34Type, StringType, StructureType, XStringType} from "../../../src/abap/types/basic";

function run(reg: IRegistry, globalConstants?: string[], release?: ABAPRelease, errorNamespace?: string,
             languageVersion?: LanguageVersion, ambigiousVoids?: string[]): Issue[] {
  let ret: Issue[] = [];

  const config = reg.getConfig().get();
  if (globalConstants) {
    config.syntax.globalConstants = globalConstants;
  }
  if (ambigiousVoids) {
    config.syntax.ambigiousVoids = ambigiousVoids;
  }
  if (release || languageVersion) {
    config.syntax.version = {
      release: (release ?? Release.Newest).name as ReleaseName,
      language: languageVersion ?? LanguageVersion.Normal,
    };
  }
  if (errorNamespace) {
    config.syntax.errorNamespace = errorNamespace;
  }
  reg.setConfig(new Config(JSON.stringify(config)));
  reg.parse();

  for (const obj of getABAPObjects(reg)) {
    for (const file of obj.getABAPFiles()) {
      if (file.getStructure() === undefined) {
        throw new Error("check variables test, parser error");
      }
    }
    ret = ret.concat(new SyntaxLogic(reg, obj).run().issues);
  }
  return ret;
}

export function runMulti(objects: {filename: string, contents: string}[]): Issue[] {
  const reg = new Registry();
  for (const obj of objects) {
    const file = new MemoryFile(obj.filename, obj.contents);
    reg.addFile(file);
  }
  return run(reg);
}

function runClass(abap: string): Issue[] {
  const file = new MemoryFile("zcl_foobar.clas.abap", abap);
  const reg = new Registry().addFile(file);
  return run(reg);
}

function runInterface(abap: string): Issue[] {
  const file = new MemoryFile("zif_foobar.intf.abap", abap);
  const reg = new Registry().addFile(file);
  return run(reg);
}

export function runProgram(abap: string, globalConstants?: string[], release?: ABAPRelease, errorNamespace?: string,
                           languageVersion?: LanguageVersion, ambigiousVoids?: string[]): Issue[] {
  const file = new MemoryFile("zfoobar.prog.abap", abap);
  const reg: IRegistry = new Registry().addFile(file);
  return run(reg, globalConstants, release, errorNamespace, languageVersion, ambigiousVoids);
}

////////////////////////////////////////////////////////////

describe("syntax.ts, Check Variables", () => {

  const ztab = `
  <?xml version="1.0" encoding="utf-8"?>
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
     <DD09L>
      <TABNAME>ZTAB</TABNAME>
      <AS4LOCAL>A</AS4LOCAL>
      <TABKAT>0</TABKAT>
      <TABART>APPL0</TABART>
      <BUFALLOW>N</BUFALLOW>
     </DD09L>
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
      <DD03P>
       <TABNAME>ZTAB</TABNAME>
       <FIELDNAME>VALUE1</FIELDNAME>
       <DDLANGUAGE>E</DDLANGUAGE>
       <POSITION>0002</POSITION>
       <ADMINFIELD>0</ADMINFIELD>
       <INTTYPE>X</INTTYPE>
       <INTLEN>000004</INTLEN>
       <DATATYPE>INT4</DATATYPE>
       <LENG>000010</LENG>
       <MASK>  INT4</MASK>
      </DD03P>
     </DD03P_TABLE>
    </asx:values>
   </asx:abap>
  </abapGit>`;

  it("program, variable foobar not found", () => {
    const abap = "WRITE foobar.\n";
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.contain("foobar");
  });

  it("program, foobar found", () => {
    const abap = "DATA foobar.\nWRITE foobar.\n";
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("program, MESAGE", () => {
    const abap = "DATA foobar.\nMESSAGe e000(zz) WITH foobar.\n";
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("program, constant", () => {
    const abap = "CONSTANTS foobar TYPE c VALUE 'B'.\nWRITE foobar.\n";
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("program, constant, begin", () => {
    const abap =
      "CONSTANTS: BEGIN OF c_mode,\n" +
      "             create TYPE i VALUE 1,\n" +
      "           END OF c_mode.\n" +
      "WRITE c_mode-create.\n";
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("program, foobar found, typed", () => {
    const abap = "DATA foobar TYPE c LENGTH 1.\nWRITE foobar.\n";
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("program, call method of global class, class not found", () => {
    const abap = `
DATA field TYPE i.
field = zcl_global_class=>method( ).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
  });

  it("program, SPLIT", () => {
    const abap = "DATA lt_foobar TYPE STANDARD TABLE OF string.\n" +
      "SPLIT 'sfsds' AT 's' INTO TABLE lt_foobar.";
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("program, inline definition", () => {
    const abap = "DATA(foobar) = 2.\nWRITE foobar.\n";
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equals(undefined);
  });

  it("program, variable foobar not found, target", () => {
    const abap = "foobar = 2.\n";
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.contain("\"foobar\" not found");
  });

  it("program, foobar found, target", () => {
    const abap = "DATA foobar.\nfoobar = 2.\n";
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("class, test seam and injection", () => {
    const clas = `
CLASS zcl_foobar DEFINITION PUBLIC FINAL CREATE PUBLIC.
  PUBLIC SECTION.
    METHODS run.
  PRIVATE SECTION.
    CLASS-DATA gv_value TYPE i.
ENDCLASS.

CLASS zcl_foobar IMPLEMENTATION.
  METHOD run.
    TEST-SEAM authorization_seam.
      gv_value = 1.
    END-TEST-SEAM.
  ENDMETHOD.
ENDCLASS.
`;

    const test = `
CLASS ltcl_test DEFINITION FOR TESTING RISK LEVEL HARMLESS DURATION SHORT.
  PRIVATE SECTION.
    METHODS test FOR TESTING.
ENDCLASS.

CLASS ltcl_test IMPLEMENTATION.
  METHOD test.
    DATA lo_cut TYPE REF TO zcl_foobar.
    CREATE OBJECT lo_cut.

    TEST-INJECTION authorization_seam.
      gv_value = 2.
    END-TEST-INJECTION.

    lo_cut->run( ).
  ENDMETHOD.
ENDCLASS.`;

    const issues = runMulti([
      {filename: "zcl_foobar.clas.abap", contents: clas},
      {filename: "zcl_foobar.clas.testclasses.abap", contents: test},
    ]);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("program, abap_true", () => {
    const abap = "WRITE abap_true.\nWRITE ABAP_TRUE.\n";
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("program, SET CURSOR", () => {
    const abap = "SET CURSOR FIELD 'P_PASS'.";
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("program, sy field", () => {
    const abap = "WRITE sy-uname.\nWRITE SY-UNAME.\n";
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("program, TABLES", () => {
    const abap = "TABLES zmoo.\nWRITE zmoo.\n";
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("program, LOOP AT SCREEN", () => {
    const abap = "LOOP AT SCREEN.\nENDLOOP.\n";
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("program, parameter", () => {
    const abap = "PARAMETERS: p_moo TYPE i.\nWRITE p_moo.\n";
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("program, parameter", () => {
    const abap = "DATA: local TYPE i,\n" +
      "                 buffer TYPE c.\n" +
      "IMPORT name = local FROM DATA BUFFER buffer.\n";
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("program, STATICS", () => {
    const abap = "FORM foo.\n" +
      "  STATICS: foo TYPE i.\n" +
      "  WRITE foo.\n" +
      "ENDFORM.\n";
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("program, line_exists", () => {
    const abap = "DATA lt_data TYPE i.\n" +
      "IF line_exists( lt_data[ id = '2' ] ).\n" +
      "ENDIF.\n";
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
  });

  it("program, different scope", () => {
    const abap = "FORM foobar1.\n" +
      "  DATA moo.\n" +
      "ENDFORM.\n" +
      "FORM foobar2.\n" +
      "  WRITE moo.\n" +
      "ENDFORM.\n";
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.contain("moo");
  });

  it("program, global scope", () => {
    const abap = "DATA moo.\n" +
      "FORM foo.\n" +
      "  WRITE moo.\n" +
      "ENDFORM.\n";
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("program, FORM parameter", () => {
    const abap = "FORM foo USING boo.\n" +
      "WRITE boo.\n" +
      "ENDFORM.\n";
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("program, offset", () => {
    const abap = "DATA lv_string TYPE string.\n" +
      "lv_string = lv_string+sy-fdpos.\n";
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("program, class definition not found", () => {
    const abap = "CLASS lcl_foobar IMPLEMENTATION.\n" +
      "ENDCLASS.\n";
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
  });

  it("program, class definition not found", () => {
    const abap = `
CLASS lcl_foobar IMPLEMENTATION.
  METHOD moo.
  ENDMETHOD.
  METHOD bar.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(3);
  });

  it("locals impl, class definition, one method", () => {
    const def = "CLASS lcl_foobar DEFINITION.\n" +
      "  PUBLIC SECTION.\n" +
      "    METHODS: hello IMPORTING moo TYPE string.\n" +
      "ENDCLASS.\n";
    const impl = "CLASS lcl_foobar IMPLEMENTATION.\n" +
      "  METHOD hello.\n" +
      "    WRITE moo.\n" +
      "  ENDMETHOD.\n" +
      "ENDCLASS.\n";
    const issues = runMulti([
      {filename: "zcl_sdfsdf.clas.locals_def.abap", contents: def},
      {filename: "zcl_sdfsdf.clas.locals_imp.abap", contents: impl}]);
    expect(issues.length).to.equals(0);
  });

  it("constructor, global class from program", () => {
    const clas = `
class zcl_filter definition public.
  public section.
    methods constructor importing iv_name type string.
endclass.

class zcl_filter implementation.
  method constructor.
    write iv_name.
  endmethod.
endclass.`;
    const prog = `
data ref type ref to zcl_filter.
create object ref.
    `;
    const issues = runMulti([
      {filename: "zcl_filter.clas.abap", contents: clas},
      {filename: "zprog.prog.abap", contents: prog},
    ]);
    expect(issues[0]?.getMessage()).to.contain("constructor parameter");
  });

  it("locals impl, error descriptions, double error", () => {
    const def =
      "CLASS lcl_foobar DEFINITION.\n" +
      "  PUBLIC SECTION.\n" +
      "ENDCLASS.\n";
    const impl = `
CLASS lcl_foobar IMPLEMENTATION.
  METHOD method1.
  ENDMETHOD.
  METHOD method2.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runMulti([
      {filename: "zcl_sdfsdf.clas.locals_def.abap", contents: def},
      {filename: "zcl_sdfsdf.clas.locals_imp.abap", contents: impl}]);
    expect(issues.length).to.equals(2);
    expect(issues[0].getMessage()).to.contain("method1");
    expect(issues[1].getMessage()).to.contain("method2");
  });

  it("locals impl, interface", () => {
    const def = "INTERFACE lif_foobar.\n" +
      "  METHODS: moo.\n" +
      "ENDINTERFACE.\n" +
      "CLASS lcl_foobar DEFINITION.\n" +
      "  PUBLIC SECTION.\n" +
      "    INTERFACES lif_foobar.\n" +
      "ENDCLASS.\n";
    const impl = "CLASS lcl_foobar IMPLEMENTATION.\n" +
      "  METHOD lif_foobar~moo.\n" +
      "  ENDMETHOD.\n" +
      "ENDCLASS.\n";
    const issues = runMulti([
      {filename: "zcl_sdfsdf.clas.locals_def.abap", contents: def},
      {filename: "zcl_sdfsdf.clas.locals_imp.abap", contents: impl}]);
    expect(issues.length).to.equals(0);
  });

  it("program, local superclass not found", () => {
    const abap =
      "CLASS lcl_class DEFINITION INHERITING FROM lcl_base.\n" +
      "ENDCLASS.\n" +
      "CLASS lcl_class IMPLEMENTATION.\n" +
      "ENDCLASS.\n";
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
  });

  it("program, local superclass found", () => {
    const abap =
      "CLASS lcl_base DEFINITION.\n" +
      "ENDCLASS.\n" +
      "CLASS lcl_base IMPLEMENTATION.\n" +
      "ENDCLASS.\n" +
      "CLASS lcl_class DEFINITION INHERITING FROM lcl_base.\n" +
      "ENDCLASS.\n" +
      "CLASS lcl_class IMPLEMENTATION.\n" +
      "ENDCLASS.\n";
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("program, class inheriting from itself", () => {
    const abap = `
CLASS lcl DEFINITION INHERITING FROM lcl.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.equal("Cyclic inheritance: LCL -> LCL");
  });

  it("program, indirect cycle, deferred class is not a super class", () => {
    const abap = `
CLASS lcl_b DEFINITION DEFERRED.
CLASS lcl_a DEFINITION INHERITING FROM lcl_b.
ENDCLASS.
CLASS lcl_b DEFINITION INHERITING FROM lcl_a.
ENDCLASS.
CLASS lcl_a IMPLEMENTATION.
ENDCLASS.
CLASS lcl_b IMPLEMENTATION.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.contain("not found");
  });

  it("global classes, cyclic inheritance", () => {
    const clasA = `
CLASS zcl_a DEFINITION PUBLIC INHERITING FROM zcl_b CREATE PUBLIC.
  PUBLIC SECTION.
    METHODS foo.
ENDCLASS.
CLASS zcl_a IMPLEMENTATION.
  METHOD foo.
  ENDMETHOD.
ENDCLASS.`;
    const clasB = `
CLASS zcl_b DEFINITION PUBLIC INHERITING FROM zcl_a CREATE PUBLIC.
ENDCLASS.
CLASS zcl_b IMPLEMENTATION.
ENDCLASS.`;
    const issues = runMulti([
      {filename: "zcl_a.clas.abap", contents: clasA},
      {filename: "zcl_b.clas.abap", contents: clasB}]);
    expect(issues.map(i => i.getMessage())).to.deep.equal([
      "Cyclic inheritance: ZCL_A -> ZCL_B -> ZCL_A",
      "Cyclic inheritance: ZCL_B -> ZCL_A -> ZCL_B"]);
  });

  it("global class, inheriting from a class in a cycle", () => {
    const clasA = `
CLASS zcl_a DEFINITION PUBLIC INHERITING FROM zcl_b CREATE PUBLIC.
ENDCLASS.
CLASS zcl_a IMPLEMENTATION.
ENDCLASS.`;
    const clasB = `
CLASS zcl_b DEFINITION PUBLIC INHERITING FROM zcl_a CREATE PUBLIC.
ENDCLASS.
CLASS zcl_b IMPLEMENTATION.
ENDCLASS.`;
    const clasC = `
CLASS zcl_c DEFINITION PUBLIC INHERITING FROM zcl_a CREATE PUBLIC.
ENDCLASS.
CLASS zcl_c IMPLEMENTATION.
ENDCLASS.`;
    const issues = runMulti([
      {filename: "zcl_a.clas.abap", contents: clasA},
      {filename: "zcl_b.clas.abap", contents: clasB},
      {filename: "zcl_c.clas.abap", contents: clasC}]);
    expect(issues.map(i => i.getFilename())).to.deep.equal(["zcl_a.clas.abap", "zcl_b.clas.abap"]);
  });

  it("global classes, inheritance without cycle", () => {
    const clasA = `
CLASS zcl_a DEFINITION PUBLIC INHERITING FROM zcl_b CREATE PUBLIC.
ENDCLASS.
CLASS zcl_a IMPLEMENTATION.
ENDCLASS.`;
    const clasB = `
CLASS zcl_b DEFINITION PUBLIC INHERITING FROM zcl_c CREATE PUBLIC.
ENDCLASS.
CLASS zcl_b IMPLEMENTATION.
ENDCLASS.`;
    const clasC = `
CLASS zcl_c DEFINITION PUBLIC CREATE PUBLIC.
ENDCLASS.
CLASS zcl_c IMPLEMENTATION.
ENDCLASS.`;
    const issues = runMulti([
      {filename: "zcl_a.clas.abap", contents: clasA},
      {filename: "zcl_b.clas.abap", contents: clasB},
      {filename: "zcl_c.clas.abap", contents: clasC}]);
    expect(issues.length).to.equals(0);
  });

  it("program, READ TABLE", () => {
    const abap = `TYPES: BEGIN OF ty_bar,
    tag TYPE string,
  END OF ty_bar.
DATA lt_map TYPE STANDARD TABLE OF ty_bar.
DATA iv_tag TYPE string.
READ TABLE lt_map WITH KEY tag = iv_tag TRANSPORTING NO FIELDS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("program, component after call 1, expect error", () => {
    const abap = "DATA field TYPE string.\n" +
      "field = get_something( )-date.\n";
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
  });

  it("program, definition in FOR expression", () => {
    const abap = `DATA itab TYPE STANDARD TABLE OF i.
      itab = VALUE #( FOR j = 1 THEN j + 1 UNTIL j > 10 ( j ) ).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("program, SELECT, INTO field not found", () => {
    const abap = "SELECT SINGLE field FROM foobar INTO lv_field.";
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
  });

  it("program, SELECT, database table not found, error", () => {
    const abap = "SELECT SINGLE * FROM zfoobar INTO @DATA(ls_data).";
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
  });

  it("program, SELECT, database table not found, no error", () => {
    const abap = "SELECT SINGLE * FROM something INTO @DATA(ls_data).";
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("program, SELECT, aliased field, no error expected", () => {
    const abap = "SELECT SINGLE field FROM dbtable INTO @DATA(lv_data) WHERE field = dbtable~field.";
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("program, SELECT, database table not found, no error, with WHERE", () => {
    const abap = `DATA loo TYPE string.
    SELECT SINGLE * FROM something INTO @DATA(ls_data) WHERE moo = @loo.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("program, component after call 2", () => {
    const abap = `
CLASS lcl_bar DEFINITION.
  PUBLIC SECTION.
    METHODS: run IMPORTING foo TYPE i.
    CLASS-DATA: field TYPE i.
ENDCLASS.
CLASS lcl_bar IMPLEMENTATION.
  METHOD run.
    run( lcl_bar=>field ).
  ENDMETHOD.
ENDCLASS.
    `;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("program, character offsets", () => {
    const abap = "DATA: lv_string TYPE string.\n" +
      "DATA: BEGIN OF ls_match,\n" +
      "        offset TYPE i,\n" +
      "        length TYPE i,\n" +
      "      END OF ls_match.\n" +
      "lv_string = lv_string+ls_match-offset(ls_match-length).\n";
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("program, character offsets, field symbol", () => {
    const abap = "DATA: lv_string TYPE string.\n" +
      "DATA: BEGIN OF ls_match,\n" +
      "        offset TYPE i,\n" +
      "        length TYPE i,\n" +
      "      END OF ls_match.\n" +
      "FIELD-SYMBOLS: <ls_match> LIKE ls_match.\n" +
      "lv_string = lv_string+<ls_match>-offset(<ls_match>-length).\n";
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("class, simple, no errors", () => {
    const abap = "CLASS zcl_foobar DEFINITION PUBLIC FINAL CREATE PUBLIC.\n" +
      "  PUBLIC SECTION.\n" +
      "    METHODS hello.\n" +
      "ENDCLASS.\n" +
      "CLASS zcl_foobar IMPLEMENTATION.\n" +
      "  METHOD hello.\n" +
      "  ENDMETHOD.\n" +
      "ENDCLASS.";
    const issues = runClass(abap);
    expect(issues.length).to.equals(0);
  });

  it("class, simple, method not found", () => {
    const abap = "CLASS zcl_foobar DEFINITION PUBLIC FINAL CREATE PUBLIC.\n" +
      "  PUBLIC SECTION.\n" +
      "    METHODS hello.\n" +
      "ENDCLASS.\n" +
      "CLASS zcl_foobar IMPLEMENTATION.\n" +
      "  METHOD helllloooo.\n" +
      "    WRITE moo.\n" +
      "  ENDMETHOD.\n" +
      "ENDCLASS.";
    const issues = runClass(abap);
    expect(issues.length).to.equals(2);
  });

  it("class, variable foobar not found", () => {
    const abap = "CLASS zcl_foobar DEFINITION PUBLIC FINAL CREATE PUBLIC.\n" +
      "  PUBLIC SECTION.\n" +
      "    METHODS hello.\n" +
      "ENDCLASS.\n" +
      "CLASS zcl_foobar IMPLEMENTATION.\n" +
      "  METHOD hello.\n" +
      "    WRITE foobar.\n" +
      "  ENDMETHOD.\n" +
      "ENDCLASS.";
    const issues = runClass(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.contain("foobar");
  });

  it("class, foobar, local variable", () => {
    const abap =
      "CLASS zcl_foobar DEFINITION PUBLIC FINAL CREATE PUBLIC.\n" +
      "  PUBLIC SECTION.\n" +
      "    METHODS hello.\n" +
      "ENDCLASS.\n" +
      "CLASS zcl_foobar IMPLEMENTATION.\n" +
      "  METHOD hello.\n" +
      "    DATA foobar.\n" +
      "    WRITE foobar.\n" +
      "  ENDMETHOD.\n" +
      "ENDCLASS.";
    const issues = runClass(abap);
    expect(issues.length).to.equals(0);
  });

  it("class, importing variable", () => {
    const abap =
      "CLASS zcl_foobar DEFINITION PUBLIC FINAL CREATE PUBLIC.\n" +
      "  PUBLIC SECTION.\n" +
      "    METHODS hello IMPORTING foobar TYPE c.\n" +
      "ENDCLASS.\n" +
      "CLASS zcl_foobar IMPLEMENTATION.\n" +
      "  METHOD hello.\n" +
      "    WRITE foobar.\n" +
      "  ENDMETHOD.\n" +
      "ENDCLASS.";
    const issues = runClass(abap);
    expect(issues.length).to.equals(0);
  });

  it("class, method not found, must push scope", () => {
    const abap = `
CLASS zcl_foobar DEFINITION PUBLIC FINAL CREATE PUBLIC.
  PUBLIC SECTION.
ENDCLASS.
CLASS zcl_foobar IMPLEMENTATION.
  METHOD hello.
    WRITE foobar.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runClass(abap);
    expect(issues.length).to.equals(2);
  });

  it("class, attribute", () => {
    const abap =
      "CLASS zcl_foobar DEFINITION PUBLIC FINAL CREATE PUBLIC.\n" +
      "  PUBLIC SECTION.\n" +
      "    DATA foobar TYPE c.\n" +
      "    METHODS hello.\n" +
      "ENDCLASS.\n" +
      "CLASS zcl_foobar IMPLEMENTATION.\n" +
      "  METHOD hello.\n" +
      "    WRITE foobar.\n" +
      "  ENDMETHOD.\n" +
      "ENDCLASS.";
    const issues = runClass(abap);
    expect(issues.length).to.equals(0);
  });

  it("class, constant", () => {
    const abap =
      "CLASS zcl_foobar DEFINITION PUBLIC FINAL CREATE PUBLIC.\n" +
      "  PUBLIC SECTION.\n" +
      "    CONSTANTS foobar TYPE c VALUE 'B'.\n" +
      "    METHODS hello.\n" +
      "ENDCLASS.\n" +
      "CLASS zcl_foobar IMPLEMENTATION.\n" +
      "  METHOD hello.\n" +
      "    WRITE foobar.\n" +
      "  ENDMETHOD.\n" +
      "ENDCLASS.";
    const issues = runClass(abap);
    expect(issues.length).to.equals(0);
  });

  it("class, constant, BEGIN OF", () => {
    const abap =
      "CLASS zcl_foobar DEFINITION PUBLIC FINAL CREATE PUBLIC.\n" +
      "  PUBLIC SECTION.\n" +
      "    CONSTANTS: BEGIN OF foobar,\n" +
      "                 loo TYPE c VALUE 'B',\n" +
      "               END OF foobar.\n" +
      "    METHODS hello.\n" +
      "ENDCLASS.\n" +
      "CLASS zcl_foobar IMPLEMENTATION.\n" +
      "  METHOD hello.\n" +
      "    WRITE foobar-loo.\n" +
      "  ENDMETHOD.\n" +
      "ENDCLASS.";
    const issues = runClass(abap);
    expect(issues.length).to.equals(0);
  });

  it("class, changing parameter", () => {
    const abap =
      "CLASS zcl_foobar DEFINITION PUBLIC FINAL CREATE PUBLIC.\n" +
      "  PUBLIC SECTION.\n" +
      "    METHODS hello.\n" +
      "  PRIVATE SECTION.\n" +
      "    METHODS moo CHANGING cv_changing TYPE i.\n" +
      "ENDCLASS.\n" +
      "CLASS ZCL_FOOBAR IMPLEMENTATION.\n" +
      "  METHOD hello.\n" +
      "    DATA lv_foo TYPE i.\n" +
      "    moo( CHANGING cv_changing = lv_foo ).\n" +
      "  ENDMETHOD.\n" +
      "  METHOD moo.\n" +
      "  ENDMETHOD.\n" +
      "ENDCLASS.";
    const issues = runClass(abap);
    expect(issues.length).to.equals(0);
  });

  it("class, class-data, BEGIN OF", () => {
    const abap =
      "CLASS zcl_foobar DEFINITION PUBLIC FINAL CREATE PUBLIC.\n" +
      "  PUBLIC SECTION.\n" +
      "    CLASS-DATA: BEGIN OF foobar,\n" +
      "                  loo TYPE c,\n" +
      "                END OF foobar.\n" +
      "    METHODS hello.\n" +
      "ENDCLASS.\n" +
      "CLASS zcl_foobar IMPLEMENTATION.\n" +
      "  METHOD hello.\n" +
      "    WRITE foobar-loo.\n" +
      "  ENDMETHOD.\n" +
      "ENDCLASS.";
    const issues = runClass(abap);
    expect(issues.length).to.equals(0);
  });

  it("class, nested structured constants and class-data values", () => {
    const abap = `
CLASS lcl_test_data DEFINITION FINAL CREATE PUBLIC.
  PUBLIC SECTION.
    TYPES: BEGIN OF ty_address,
             street  TYPE char60,
             city    TYPE char40,
             country TYPE char3,
           END OF ty_address.

    CONSTANTS:
      BEGIN OF test_constants,
        BEGIN OF data_block,
          customer_id  TYPE char10    VALUE \`1000000001\`,
          address_info TYPE ty_address VALUE \`sf\`,
        END OF data_block,
      END OF test_constants.

    CLASS-DATA:
      BEGIN OF test_values,
        BEGIN OF data_block,
          customer_id  TYPE char10    VALUE \`1000000001\`,
          address_info TYPE ty_address VALUE \`sdf\`,
        END OF data_block,
      END OF test_values.
ENDCLASS.
CLASS lcl_test_data IMPLEMENTATION.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("class, me, method call", () => {
    const abap = `
      CLASS zcl_foobar DEFINITION PUBLIC FINAL CREATE PUBLIC.
        PRIVATE SECTION.
          METHODS hello.
          METHODS world.
      ENDCLASS.
      CLASS zcl_foobar IMPLEMENTATION.
        METHOD hello.
          me->world( ).
        ENDMETHOD.
        METHOD world.
        ENDMETHOD.
      ENDCLASS.`;
    const issues = runClass(abap);
    expect(issues.length).to.equals(0);
  });

  it("class, me", () => {
    const abap =
      "CLASS zcl_foobar DEFINITION PUBLIC FINAL CREATE PUBLIC.\n" +
      "  PRIVATE SECTION.\n" +
      "    DATA foobar TYPE i.\n" +
      "    METHODS hello.\n" +
      "    METHODS world.\n" +
      "ENDCLASS.\n" +
      "CLASS zcl_foobar IMPLEMENTATION.\n" +
      "  METHOD hello.\n" +
      "    me->world( ).\n" +
      "  ENDMETHOD.\n" +
      "  METHOD world.\n" +
      "    WRITE me->foobar.\n" +
      "  ENDMETHOD.\n" +
      "ENDCLASS.";
    const issues = runClass(abap);
    expect(issues.length).to.equals(0);
  });

  it("class, private attribute", () => {
    const abap =
      "CLASS zcl_foobar DEFINITION PUBLIC FINAL CREATE PUBLIC.\n" +
      "  PROTECTED SECTION.\n" +
      "    METHODS hello.\n" +
      "  PRIVATE SECTION.\n" +
      "    DATA foobar TYPE i.\n" +
      "    DATA bar TYPE i.\n" +
      "ENDCLASS.\n" +
      "CLASS zcl_foobar IMPLEMENTATION.\n" +
      "  METHOD hello.\n" +
      "    WRITE foobar.\n" +
      "  ENDMETHOD.\n" +
      "ENDCLASS.";
    const issues = runClass(abap);
    expect(issues.length).to.equals(0);
  });

  it("class implementing interface", () => {
    const clas =
      "CLASS zcl_foobar DEFINITION PUBLIC FINAL CREATE PUBLIC.\n" +
      "  PUBLIC SECTION.\n" +
      "    INTERFACES zif_foobar .\n" +
      "ENDCLASS.\n" +
      "CLASS ZCL_FOOBAR IMPLEMENTATION.\n" +
      "  METHOD zif_foobar~method1.\n" +
      "    WRITE foo.\n" +
      "  ENDMETHOD.\n" +
      "ENDCLASS.\n";
    const intf =
      "INTERFACE zif_foobar PUBLIC.\n" +
      "  METHODS method1 IMPORTING foo TYPE i.\n" +
      "ENDINTERFACE.";
    const issues = runMulti([
      {filename: "zcl_foobar.clas.abap", contents: clas},
      {filename: "zif_foobar.intf.abap", contents: intf}]);
    expect(issues.length).to.equals(0);
  });

  it("super class not found", () => {
    const clas =
      "CLASS zcl_foobar DEFINITION PUBLIC INHERITING FROM zcl_super FINAL CREATE PUBLIC.\n" +
      "ENDCLASS.\n" +
      "CLASS zcl_foobar IMPLEMENTATION.\n" +
      "ENDCLASS.\n";
    const issues = runClass(clas);
    expect(issues.length).to.equals(1);
  });

  it("protected attribute from super class", () => {
    const sup = `
      CLASS zcl_super DEFINITION PUBLIC CREATE PUBLIC.
        PROTECTED SECTION.
          DATA foobar TYPE i.
      ENDCLASS.
      CLASS ZCL_SUPER IMPLEMENTATION.
      ENDCLASS.`;
    const clas =
      "CLASS zcl_foobar DEFINITION PUBLIC INHERITING FROM zcl_super FINAL CREATE PUBLIC.\n" +
      "  PUBLIC SECTION.\n" +
      "    METHODS hello.\n" +
      "ENDCLASS.\n" +
      "CLASS zcl_foobar IMPLEMENTATION.\n" +
      "  METHOD hello.\n" +
      "    WRITE foobar.\n" +
      "  ENDMETHOD.\n" +
      "ENDCLASS.\n";
    const issues = runMulti([
      {filename: "zcl_foobar.clas.abap", contents: clas},
      {filename: "zcl_super.clas.abap", contents: sup}]);
    expect(issues.length).to.equals(0);
  });

  it("super class not found, local variable found", () => {
    const clas =
      "CLASS zcl_foobar DEFINITION PUBLIC INHERITING FROM zcl_super FINAL CREATE PUBLIC.\n" +
      "  PRIVATE SECTION.\n" +
      "    DATA foobar TYPE i.\n" +
      "    METHODS hello.\n" +
      "ENDCLASS.\n" +
      "CLASS zcl_foobar IMPLEMENTATION.\n" +
      "  METHOD hello.\n" +
      "    DATA foobar TYPE i.\n" +
      "    WRITE foobar.\n" +
      "  ENDMETHOD.\n" +
      "ENDCLASS.\n";
    const issues = runClass(clas);
    expect(issues.length).to.equals(1);
  });

  // skipped for now, the object is inconsistent, missing main ABAP file
  it.skip("function module definition not found", () => {
    const code = "FUNCTION zagtest_function_module.\n" +
      "ENDFUNCTION.";

    const issues = runMulti([
      {filename: "zagtest_function_group.fugr.zagtest_function_module.abap", contents: code}]);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.contain("not found");
  });

  it("function module", () => {
    const xml =
      "<?xml version=\"1.0\" encoding=\"utf-8\"?>\n" +
      "<abapGit version=\"v1.0.0\" serializer=\"LCL_OBJECT_FUGR\" serializer_version=\"v1.0.0\">\n" +
      " <asx:abap xmlns:asx=\"http://www.sap.com/abapxml\" version=\"1.0\">\n" +
      "  <asx:values>\n" +
      "   <AREAT>test</AREAT>\n" +
      "   <INCLUDES>\n" +
      "    <SOBJ_NAME>LZAGTEST_FUNCTION_GROUPTOP</SOBJ_NAME>\n" +
      "    <SOBJ_NAME>SAPLZAGTEST_FUNCTION_GROUP</SOBJ_NAME>\n" +
      "   </INCLUDES>\n" +
      "   <FUNCTIONS>\n" +
      "    <item>\n" +
      "     <FUNCNAME>ZAGTEST_FUNCTION_MODULE</FUNCNAME>\n" +
      "     <SHORT_TEXT>test</SHORT_TEXT>\n" +
      "     <IMPORT>\n" +
      "      <RSIMP>\n" +
      "       <PARAMETER>IMPORT_PARAMETER</PARAMETER>\n" +
      "       <REFERENCE>X</REFERENCE>\n" +
      "       <TYP>C</TYP>\n" +
      "      </RSIMP>\n" +
      "     </IMPORT>\n" +
      "    </item>\n" +
      "   </FUNCTIONS>\n" +
      "  </asx:values>\n" +
      " </asx:abap>\n" +
      "</abapGit>";

    const code = "FUNCTION zagtest_function_module.\n" +
      "  WRITE import_parameter.\n" +
      "ENDFUNCTION.";

    const issues = runMulti([
      {filename: "zagtest_function_group.fugr.xml", contents: xml},
      {filename: "zagtest_function_group.fugr.zagtest_function_module.abap", contents: code}]);
    expect(issues.length).to.equals(0);
  });

  it("redefined method with parameter", () => {
    const clas =
      "CLASS zcl_foobar DEFINITION PUBLIC INHERITING FROM zcl_super FINAL CREATE PUBLIC.\n" +
      "  PUBLIC SECTION.\n" +
      "    METHODS method1 REDEFINITION.\n" +
      "ENDCLASS.\n" +
      "CLASS zcl_foobar IMPLEMENTATION.\n" +
      "  METHOD method1.\n" +
      "    WRITE parameter.\n" +
      "  ENDMETHOD.\n" +
      "ENDCLASS.\n";
    const sup =
      "CLASS zcl_super DEFINITION PUBLIC CREATE PUBLIC.\n" +
      "  PUBLIC SECTION.\n" +
      "    METHODS method1 IMPORTING parameter TYPE c.\n" +
      "ENDCLASS.\n" +
      "CLASS ZCL_SUPER IMPLEMENTATION.\n" +
      "  METHOD method1." +
      "  ENDMETHOD." +
      "ENDCLASS.";
    const issues = runMulti([
      {filename: "zcl_foobar.clas.abap", contents: clas},
      {filename: "zcl_super.clas.abap", contents: sup}]);
    expect(issues.length).to.equals(0);
  });

  it("method call resolves when the implemented redefinition is invalid", () => {
    const abap = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS bar REDEFINITION.
    METHODS foo.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD bar.
    foo( ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.contain("bar");
  });

  it("redefined method with parameter, 2 steps up", () => {
    const clas =
      "CLASS zcl_foobar DEFINITION PUBLIC INHERITING FROM zcl_super1 FINAL CREATE PUBLIC.\n" +
      "  PUBLIC SECTION.\n" +
      "    METHODS method1 REDEFINITION.\n" +
      "ENDCLASS.\n" +
      "CLASS zcl_foobar IMPLEMENTATION.\n" +
      "  METHOD method1.\n" +
      "    WRITE parameter.\n" +
      "  ENDMETHOD.\n" +
      "ENDCLASS.\n";
    const sup1 =
      "CLASS zcl_super1 DEFINITION PUBLIC INHERITING FROM zcl_super2 CREATE PUBLIC.\n" +
      "ENDCLASS.\n" +
      "CLASS ZCL_SUPER1 IMPLEMENTATION.\n" +
      "ENDCLASS.";
    const sup2 =
      "CLASS zcl_super2 DEFINITION PUBLIC CREATE PUBLIC.\n" +
      "  PUBLIC SECTION.\n" +
      "    METHODS method1 IMPORTING parameter TYPE c.\n" +
      "ENDCLASS.\n" +
      "CLASS ZCL_SUPER2 IMPLEMENTATION.\n" +
      "  METHOD method1." +
      "  ENDMETHOD." +
      "ENDCLASS.";
    const issues = runMulti([
      {filename: "zcl_foobar.clas.abap", contents: clas},
      {filename: "zcl_super1.clas.abap", contents: sup1},
      {filename: "zcl_super2.clas.abap", contents: sup2}]);
    expect(issues.length).to.equals(0);
  });

  it("class implementing interface, referencing data from interface", () => {
    const clas =
      "CLASS zcl_foobar DEFINITION PUBLIC FINAL CREATE PUBLIC.\n" +
      "  PUBLIC SECTION.\n" +
      "    INTERFACES zif_foobar2.\n" +
      "    METHODS bar.\n" +
      "ENDCLASS.\n" +
      "CLASS ZCL_FOOBAR IMPLEMENTATION.\n" +
      "  METHOD bar.\n" +
      "    WRITE zif_foobar2~boo.\n" +
      "  ENDMETHOD.\n" +
      "ENDCLASS.\n";
    const intf =
      "INTERFACE zif_foobar2 PUBLIC.\n" +
      "  DATA boo TYPE c LENGTH 1.\n" +
      "ENDINTERFACE.";
    const issues = runMulti([
      {filename: "zcl_foobar.clas.abap", contents: clas},
      {filename: "zif_foobar2.intf.abap", contents: intf}]);
    expect(issues.length).to.equals(0);
  });

  it("CREATE DATA string", () => {
    const abap = "DATA foo TYPE c.\n" +
      "CREATE DATA foo TYPE string.\n";
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("CREATE DATA dynamic standard table with empty key in open-abap", () => {
    const abap = `DATA casting_table TYPE REF TO data.
DATA table_name TYPE string.
CREATE DATA casting_table TYPE STANDARD TABLE OF (table_name) WITH EMPTY KEY.`;
    const issues = runProgram(abap, [], Release["open-abap"]);
    expect(issues[0]?.getMessage()).to.equals(undefined);
  });

  it("FORMAT INTENSIFIED OFF.", () => {
    const abap = "FORMAT INTENSIFIED OFF.\n";
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("FILTER", () => {
    const abap = `
TYPES: BEGIN OF ty_bar,
         alive TYPE abap_bool,
       END OF ty_bar.
DATA cells TYPE STANDARD TABLE OF ty_bar WITH NON-UNIQUE SORTED KEY key_alive COMPONENTS alive.
DATA(result) = lines( FILTER #( cells USING KEY key_alive WHERE alive = abap_true ) ).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("value from ENUM, procedural", () => {
    const abap = `
    TYPES: BEGIN OF ENUM enum_name,
            value1,
    END OF ENUM enum_name.
    DATA var_name TYPE enum_name.
    var_name = value1.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("value from ENUM, object oriented", () => {
    const abap = `CLASS lcl_foo DEFINITION.
        PUBLIC SECTION.
          TYPES:
            BEGIN OF ENUM enum_name,
              value1,
            END OF ENUM enum_name.
          METHODS: moo.
      ENDCLASS.
      CLASS lcl_foo IMPLEMENTATION.
        METHOD moo.
          WRITE value1.
        ENDMETHOD.
      ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("RAISE EVENT, EXPORTING parameter not type-compatible", () => {
    const abap = `
TYPES ty_value TYPE c LENGTH 128.

CLASS lcl_sender DEFINITION.
  PUBLIC SECTION.
    EVENTS onf4
      EXPORTING
        VALUE(e_fieldvalue) TYPE ty_value OPTIONAL.
    METHODS run.
ENDCLASS.

CLASS lcl_sender IMPLEMENTATION.
  METHOD run.
    DATA lv_text TYPE string.
    lv_text = \`hello\`.
    RAISE EVENT onf4 EXPORTING e_fieldvalue = lv_text.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  NEW lcl_sender( )->run( ).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.contain("E_FIELDVALUE");
    expect(issues[0].getStart().getRow()).to.equal(16);
  });

  it("RAISE EVENT, EXPORTING parameters, ok", () => {
    const abap = `
TYPES ty_value TYPE c LENGTH 128.

INTERFACE lif.
  EVENTS changed EXPORTING VALUE(iv_count) TYPE i.
ENDINTERFACE.

CLASS lcl_sender DEFINITION.
  PUBLIC SECTION.
    INTERFACES lif.
    EVENTS onf4
      EXPORTING
        VALUE(e_fieldvalue) TYPE ty_value OPTIONAL.
    CLASS-EVENTS static_event EXPORTING VALUE(iv_text) TYPE string.
    METHODS run.
ENDCLASS.

CLASS lcl_sender IMPLEMENTATION.
  METHOD run.
    DATA lv_value TYPE ty_value.
    RAISE EVENT onf4 EXPORTING e_fieldvalue = lv_value.
    RAISE EVENT onf4 EXPORTING e_fieldvalue = 'literal'.
    RAISE EVENT onf4.
    RAISE EVENT static_event EXPORTING iv_text = |hello { lv_value }|.
    RAISE EVENT lif~changed EXPORTING iv_count = 2.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("RAISE EVENT, event only declared in subclass", () => {
    const abap = `
CLASS lcl_base DEFINITION.
  PUBLIC SECTION.
    METHODS run.
ENDCLASS.

CLASS lcl_sub DEFINITION INHERITING FROM lcl_base.
  PUBLIC SECTION.
    EVENTS ev.
ENDCLASS.

CLASS lcl_base IMPLEMENTATION.
  METHOD run.
* The event is declared in the subclass only, not in lcl_base.
    RAISE EVENT ev.
  ENDMETHOD.
ENDCLASS.

CLASS lcl_sub IMPLEMENTATION.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.contain("ev");
    expect(issues[0].getStart().getRow()).to.equal(15);
  });

  it("RAISE EVENT, event declared in super class, ok", () => {
    const abap = `
CLASS lcl_base DEFINITION.
  PUBLIC SECTION.
    EVENTS ev.
ENDCLASS.

CLASS lcl_sub DEFINITION INHERITING FROM lcl_base.
  PUBLIC SECTION.
    METHODS run.
ENDCLASS.

CLASS lcl_base IMPLEMENTATION.
ENDCLASS.

CLASS lcl_sub IMPLEMENTATION.
  METHOD run.
    RAISE EVENT ev.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("event handler parameter", () => {
    const abap = "CLASS zcl_moo DEFINITION CREATE PUBLIC.\n" +
      "  PUBLIC SECTION.\n" +
      "    METHODS double_click\n" +
      "      FOR EVENT double_click OF cl_salv_events_table\n" +
      "      IMPORTING !row !column.\n" +
      "ENDCLASS.\n" +
      "CLASS zcl_moo IMPLEMENTATION.\n" +
      "  METHOD double_click.\n" +
      "    WRITE row.\n" +
      "  ENDMETHOD.\n" +
      "ENDCLASS.";
    const issues = runClass(abap);
    expect(issues.length).to.equals(0);
  });

  it("event handler, implicit SENDER parameter is typed with the raising class", () => {
    const abap = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    EVENTS moo.
    METHODS name RETURNING VALUE(str) TYPE string.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD name.
  ENDMETHOD.
ENDCLASS.

CLASS handler DEFINITION.
  PUBLIC SECTION.
    METHODS on_moo FOR EVENT moo OF lcl IMPORTING sender.
ENDCLASS.
CLASS handler IMPLEMENTATION.
  METHOD on_moo.
    DATA str TYPE string.
    str = sender->name( ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("event handler, SENDER, calling unknown method is an error", () => {
    const abap = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    EVENTS moo.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
ENDCLASS.

CLASS handler DEFINITION.
  PUBLIC SECTION.
    METHODS on_moo FOR EVENT moo OF lcl IMPORTING sender.
ENDCLASS.
CLASS handler IMPLEMENTATION.
  METHOD on_moo.
    sender->does_not_exist( ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.contain("does_not_exist");
  });

  it("program, global constant", () => {
    const abap = "WRITE hello_world.\n";
    const issues = runProgram(abap, ["hello_world"]);
    expect(issues.length).to.equals(0);
  });

  it("class implementing interface, aliased implementation", () => {
    const intf =
      "INTERFACE zif_foobar2 PUBLIC.\n" +
      "  METHODS method1 IMPORTING foo TYPE i.\n" +
      "ENDINTERFACE.";
    const clas =
      "CLASS zcl_foobar DEFINITION PUBLIC FINAL CREATE PUBLIC.\n" +
      "  PUBLIC SECTION.\n" +
      "    INTERFACES zif_foobar2.\n" +
      "    ALIASES method1 FOR zif_foobar2~method1.\n" +
      "ENDCLASS.\n" +
      "CLASS ZCL_FOOBAR IMPLEMENTATION.\n" +
      "  METHOD method1.\n" +
      "    WRITE foo.\n" +
      "  ENDMETHOD.\n" +
      "ENDCLASS.\n";
    const issues = runMulti([
      {filename: "zcl_foobar.clas.abap", contents: clas},
      {filename: "zif_foobar2.intf.abap", contents: intf}]);
    expect(issues.length).to.equals(0);
  });

  it("class implementing interface, aliased attribute", () => {
    const intf =
      "INTERFACE zif_foobar2 PUBLIC.\n" +
      "  DATA: bar TYPE string.\n" +
      "  METHODS method1.\n" +
      "ENDINTERFACE.";
    const clas =
      "CLASS zcl_foobar DEFINITION PUBLIC FINAL CREATE PUBLIC.\n" +
      "  PUBLIC SECTION.\n" +
      "    INTERFACES zif_foobar2.\n" +
      "    ALIASES foo FOR zif_foobar2~bar.\n" +
      "ENDCLASS.\n" +
      "CLASS ZCL_FOOBAR IMPLEMENTATION.\n" +
      "  METHOD zif_foobar2~method1.\n" +
      "    WRITE foo.\n" +
      "  ENDMETHOD.\n" +
      "ENDCLASS.\n";
    const issues = runMulti([
      {filename: "zcl_foobar.clas.abap", contents: clas},
      {filename: "zif_foobar2.intf.abap", contents: intf}]);
    expect(issues.length).to.equals(0);
  });

  it("COND with LET, inline", () => {
    const abap = "DATA(x) = COND abap_bool( LET helper = '1' IN\n" +
      "  WHEN helper = '0'\n" +
      "  THEN abap_true ELSE abap_false ).\n";
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("REDUCE with INIT", () => {
    const abap = `
DATA it_result TYPE STANDARD TABLE OF string.
DATA(output) = REDUCE string( INIT result = ||
  FOR <result> IN it_result
  NEXT result = result && 'abc' ).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("SELECTION-SCREEN title, b1_tit can be set", () => {
    const abap =
      "SELECTION-SCREEN BEGIN OF BLOCK b1 WITH FRAME TITLE b1_tit.\n" +
      "SELECTION-SCREEN END OF BLOCK b1.\n" +
      "INITIALIZATION.\n" +
      "  b1_tit = 'moo'.";
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("SELECTION-SCREEN tab button", () => {
    const abap =
      "SELECTION-SCREEN: BEGIN OF TABBED BLOCK b1 FOR 18 LINES,\n" +
      "                    TAB (40) button1 USER-COMMAND push1 DEFAULT SCREEN 200,\n" +
      "                  END OF BLOCK b1.\n" +
      "SELECTION-SCREEN BEGIN OF SCREEN 200 AS SUBSCREEN.\n" +
      "SELECTION-SCREEN END OF SCREEN 200.\n" +
      "INITIALIZATION.\n" +
      "  button1 = 'moo'.";
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("program, unknown field-symbol", () => {
    const abap = "WRITE <moo>.\n";
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
  });

  it("program, just the field-symbol definition", () => {
    const abap = "FIELD-SYMBOLS: <ls_match> TYPE c.\n";
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("program, inline FS definition", () => {
    const abap = `
    DATA moo TYPE STANDARD TABLE OF string WITH EMPTY KEY.
    LOOP AT moo ASSIGNING FIELD-SYMBOL(<moo>).
      WRITE <moo>.
    ENDLOOP.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("PROG, INCLUDEs", () => {
    const prog1 = `
      DATA moo TYPE string.
      INCLUDE zincl.`;
    const zincl = `
      WRITE moo.
      WRITE boo.`;
    const issues = runMulti([
      {filename: "zprog1.prog.abap", contents: prog1},
      {filename: "zincl.prog.abap", contents: zincl},
      {filename: "zincl.prog.xml", contents: "<SUBC>I</SUBC>"}]);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.include("boo");
  });

  it("program, local class definition and implementation in include", () => {
    const prog1 = `
      DATA moo TYPE string.
      INCLUDE zincl.`;
    const zincl = `
      CLASS lcl_foobar DEFINITION FINAL.
      ENDCLASS.
      CLASS lcl_foobar IMPLEMENTATION.
      ENDCLASS.`;
    const issues = runMulti([
      {filename: "zprog1.prog.abap", contents: prog1},
      {filename: "zincl.prog.abap", contents: zincl},
      {filename: "zincl.prog.xml", contents: "<SUBC>I</SUBC>"}]);
    expect(issues.length).to.equals(0);
  });

  it("minimal function group", () => {
    const f01abap = `FORM foo.
      WRITE gv_bar.
    ENDFORM.`;
    const f01xml = `<?xml version="1.0" encoding="utf-8"?>
  <abapGit version="v1.0.0">
   <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
    <asx:values>
     <PROGDIR>
      <NAME>LZMINIMALF01</NAME>
      <SUBC>I</SUBC>
      <APPL>S</APPL>
      <RLOAD>E</RLOAD>
      <UCCHECK>X</UCCHECK>
     </PROGDIR>
     <TPOOL>
      <item>
       <ID>R</ID>
       <ENTRY>Include LZMINIMALF01</ENTRY>
       <LENGTH>20</LENGTH>
      </item>
     </TPOOL>
    </asx:values>
   </asx:abap>
  </abapGit>`;
    const topabap = `FUNCTION-POOL zminimal.
    DATA gv_bar TYPE string.`;
    const topxml = `<?xml version="1.0" encoding="utf-8"?>
    <abapGit version="v1.0.0">
     <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
      <asx:values>
       <PROGDIR>
        <NAME>LZMINIMALTOP</NAME>
        <DBAPL>S</DBAPL>
        <DBNA>D$</DBNA>
        <SUBC>I</SUBC>
        <APPL>S</APPL>
        <FIXPT>X</FIXPT>
        <LDBNAME>D$S</LDBNAME>
        <UCCHECK>X</UCCHECK>
       </PROGDIR>
      </asx:values>
     </asx:abap>
    </abapGit>`;
    const saplabap = `
    INCLUDE lzminimaltop.
    INCLUDE lzminimaluxx.
    INCLUDE lzminimalf01.`;
    const saplxml = `<?xml version="1.0" encoding="utf-8"?>
    <abapGit version="v1.0.0">
     <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
      <asx:values>
       <PROGDIR>
        <NAME>SAPLZMINIMAL</NAME>
        <DBAPL>S</DBAPL>
        <DBNA>D$</DBNA>
        <SUBC>F</SUBC>
        <APPL>S</APPL>
        <RLOAD>E</RLOAD>
        <FIXPT>X</FIXPT>
        <LDBNAME>D$S</LDBNAME>
        <UCCHECK>X</UCCHECK>
       </PROGDIR>
      </asx:values>
     </asx:abap>
    </abapGit>`;
    const fugrxml = `<?xml version="1.0" encoding="utf-8"?>
    <abapGit version="v1.0.0" serializer="LCL_OBJECT_FUGR" serializer_version="v1.0.0">
     <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
      <asx:values>
       <AREAT>Minimal</AREAT>
       <INCLUDES>
       <SOBJ_NAME>LZMINIMALF01</SOBJ_NAME>
       <SOBJ_NAME>LZMINIMALTOP</SOBJ_NAME>
       <SOBJ_NAME>SAPLZMINIMAL</SOBJ_NAME>
       </INCLUDES>
       <FUNCTIONS>
        <item>
         <FUNCNAME>Z_MINIMAL</FUNCNAME>
         <SHORT_TEXT>hello</SHORT_TEXT>
        </item>
       </FUNCTIONS>
      </asx:values>
     </asx:abap>
    </abapGit>`;
    const functionabap = `FUNCTION z_minimal.
      WRITE gv_bar.
      PERFORM foo.
    ENDFUNCTION.`;
    const issues = runMulti([
      {filename: "zminimal.fugr.lzminimalf01.abap", contents: f01abap},
      {filename: "zminimal.fugr.lzminimalf01.xml", contents: f01xml},
      {filename: "zminimal.fugr.lzminimaltop.abap", contents: topabap},
      {filename: "zminimal.fugr.lzminimaltop.xml", contents: topxml},
      {filename: "zminimal.fugr.saplzminimal.abap", contents: saplabap},
      {filename: "zminimal.fugr.saplzminimal.xml", contents: saplxml},
      {filename: "zminimal.fugr.xml", contents: fugrxml},
      {filename: "zminimal.fugr.z_minimal.abap", contents: functionabap}]);
    expect(issues.length).to.equals(0);
  });

  it("PROG, wrong sequence of definition and implementation", () => {
    const abap = `
    CLASS lcl_foobar IMPLEMENTATION.
    ENDCLASS.
    CLASS lcl_foobar DEFINITION FINAL.
    ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
  });

  it("PROG, selection screen comment", () => {
    const abap = `
      SELECTION-SCREEN COMMENT 1(10) s_url FOR FIELD p_foo.
      PARAMETERS p_foo TYPE string.
      INITIALIZATION.
        s_url = 'sdf'.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("PROG, PERFORM not found", () => {
    const abap = `PERFORM foo.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
  });

  it("PROG, PERFORM found", () => {
    const abap = `
    FORM foo.
    ENDFORM.
    PERFORM foo.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("PROG, PERFORM cyclic, allowed", () => {
    const abap = `
      FORM bar.
        PERFORM foo.
      ENDFORM.
      FORM foo.
        PERFORM bar.
      ENDFORM.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("CONSTANTS, missing VALUE", () => {
    const abap = `CONSTANTS foo TYPE string.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
  });

  it("CONSTANTS, literals joined with & longer than 255 characters", () => {
    const abap = `CONSTANTS foo TYPE string VALUE
      \`${"a".repeat(100)}\` &
      \`${"b".repeat(100)}\` &
      \`${"c".repeat(80)}\`.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.contain("is longer than 255 characters");
  });

  it("CONSTANTS, character literals joined with & longer than 255 characters", () => {
    const abap = `CONSTANTS foo TYPE c LENGTH 280 VALUE
      '${"a".repeat(100)}' &
      '${"b".repeat(100)}' &
      '${"c".repeat(80)}'.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.contain("is longer than 255 characters");
  });

  it("number literal of more than 31 digits", () => {
    const n32 = "12345678901234567890123456789012";
    const sources = [
      `d = ${n32}.`,
      `d = -${n32}.`,
      `d = 00000000000000000000000000000001.`,
      `d = 1 + ${n32}.`,
      `IF d = ${n32}.\nENDIF.`,
      `DATA q TYPE p LENGTH 16 VALUE ${n32}.`,
      `CONSTANTS c TYPE decfloat34 VALUE ${n32}.`,
    ];
    for (const source of sources) {
      const issues = runProgram(`DATA d TYPE decfloat34.\n${source}`);
      expect(issues.length, source).to.equals(1);
      expect(issues[0].getMessage(), source).to.contain("has more than 31 digits");
    }
  });

  it("number literal of 31 digits, ok", () => {
    const n31 = "1234567890123456789012345678901";
    const sources = [
      `d = ${n31}.`,
      `d = -${n31}.`,
      `d = 0000000000000000000000000000001.`,
      `DATA q TYPE p LENGTH 16 VALUE ${n31}.`,
    ];
    for (const source of sources) {
      const issues = runProgram(`DATA d TYPE decfloat34.\n${source}`);
      expect(issues.length, source).to.equals(0);
    }
  });

  it("CONSTANTS, literals joined with & of exactly 255 characters, ok", () => {
    const abap = `CONSTANTS foo TYPE string VALUE
      \`${"a".repeat(100)}\` &
      \`${"b".repeat(100)}\` &
      \`${"c".repeat(55)}\`.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("CONSTANTS, literals joined with &, a doubled delimiter counts as one character, ok", () => {
    const abap = `CONSTANTS foo TYPE c LENGTH 255 VALUE
      '${"a".repeat(100)}' &
      '${"b".repeat(100)}' &
      '${"c".repeat(54)}'''.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("class CONSTANTS, literals joined with & longer than 255 characters", () => {
    const abap = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CONSTANTS foo TYPE string VALUE
      \`${"a".repeat(100)}\` &
      \`${"b".repeat(100)}\` &
      \`${"c".repeat(80)}\`.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.contain("is longer than 255 characters");
  });

  it("DATA VALUE, literals joined with & longer than 255 characters", () => {
    const abap = `DATA foo TYPE string VALUE
      \`${"a".repeat(100)}\` &
      \`${"b".repeat(100)}\` &
      \`${"c".repeat(80)}\`.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.contain("is longer than 255 characters");
  });

  it("assignment, literals joined with & longer than 255 characters", () => {
    const abap = `DATA foo TYPE string.
    foo = '${"a".repeat(100)}' &
      '${"b".repeat(100)}' &
      '${"c".repeat(80)}'.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.contain("is longer than 255 characters");
  });

  it("method argument, literals joined with & longer than 255 characters", () => {
    const abap = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS bar IMPORTING val TYPE string.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD bar.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  lcl=>bar( \`${"a".repeat(100)}\` &
    \`${"b".repeat(100)}\` &
    \`${"c".repeat(80)}\` ).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.contain("is longer than 255 characters");
  });

  it("assignment, literals joined with && longer than 255 characters, ok", () => {
    const abap = `DATA foo TYPE string.
    foo = \`${"a".repeat(100)}\` &&
      \`${"b".repeat(100)}\` &&
      \`${"c".repeat(80)}\`.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("assignment, string templates longer than 255 characters, ok", () => {
    const abap = `DATA foo TYPE string.
    foo = |${"a".repeat(100)}| &&
      |${"b".repeat(100)}| &&
      |${"c".repeat(80)}|.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("DATA, negative LENGTH", () => {
    const abap = `DATA foo TYPE c LENGTH -5.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
  });

  it("DATA, double lenght specified", () => {
    const abap = `DATA foo(4) TYPE c length 2.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
  });

  it("expect syntax error, <comp> not found", () => {
    const abap = `DATA ls_structure TYPE string.
    ASSIGN COMPONENT 'FOO' OF STRUCTURE ls_structure TO <comp>.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
  });

  it("SORT, expect 0 errors", () => {
    const abap = `DATA tab TYPE STANDARD TABLE OF i.
      SORT tab BY table_line.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("Field offset, lv_i not specified", () => {
    const abap = `
      DATA rv_s TYPE c LENGTH 10.
      rv_s+lv_i(1) = 'a'.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.contain("lv_i");
  });

  it("DATA, already specified", () => {
    const abap = `DATA foo.\nDATA foo.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
  });

  it("program, constant, begin, error", () => {
    const abap =
      "CONSTANTS: BEGIN OF c_mode,\n" +
      "             create TYPE i VALUE 1,\n" +
      "           END OF c_mode.\n" +
      "WRITE create.\n";
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
  });

  it("program, sy field, unknown field", () => {
    const abap = "WRITE sy-fooboo.\n";
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
  });

  it("program, definition in FOR expression, should not work after", () => {
    const abap = "DATA itab TYPE STANDARD TABLE OF i.\n" +
      "itab = VALUE #( FOR j = 1 THEN j + 1 UNTIL j > 10 ( j ) ).\n" +
      "WRITE j.";
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
  });

  it("constant from super class", () => {
    const abap = `
CLASS lcl_super DEFINITION.
  PUBLIC SECTION.
    CONSTANTS const TYPE i VALUE 1.
ENDCLASS.
CLASS lcl_super IMPLEMENTATION.
ENDCLASS.

CLASS lcl_sub DEFINITION INHERITING FROM lcl_super.
  PUBLIC SECTION.
    METHODS moo.
ENDCLASS.
CLASS lcl_sub IMPLEMENTATION.
  METHOD moo.
    WRITE const.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("static class not found", () => {
    const abap = `zcl_bar=>method( ).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.include("zcl_bar");
  });

  it("static method not found", () => {
    const abap = `
    CLASS lcl_bar DEFINITION.
    ENDCLASS.
    CLASS lcl_bar IMPLEMENTATION.
    ENDCLASS.
    lcl_bar=>moo( ).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.include("moo");
  });

  it("static method found", () => {
    const abap = `
    CLASS lcl_bar DEFINITION.
      PUBLIC SECTION.
        CLASS-METHODS: moo.
    ENDCLASS.
    CLASS lcl_bar IMPLEMENTATION.
      METHOD moo.
      ENDMETHOD.
    ENDCLASS.
    lcl_bar=>moo( ).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("voided class should not give error", () => {
    const abap = `
  cl_foobar=>moo(
    act = 123
    exp = '3344' ).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("call instance method", () => {
    const abap = `
CLASS zcl_foobar DEFINITION.
  PUBLIC SECTION.
    METHODS hello.
ENDCLASS.
CLASS zcl_foobar IMPLEMENTATION.
  METHOD hello.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  DATA foo TYPE REF TO zcl_foobar.
  CREATE OBJECT foo.
  foo->hello( ).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("longer chain, ref to itself", () => {
    const abap = `
CLASS lcl_bar DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS: get_gui RETURNING VALUE(sdf) TYPE REF TO lcl_bar.
    METHODS: go_home.
ENDCLASS.
CLASS lcl_bar IMPLEMENTATION.
  METHOD get_gui.
  ENDMETHOD.
  METHOD go_home.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  lcl_bar=>get_gui( )->go_home( ).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("longer chain, with interface", () => {
    const abap = `
  INTERFACE lif_foo.
    METHODS go_home.
  ENDINTERFACE.
  CLASS lcl_bar DEFINITION.
    PUBLIC SECTION.
      CLASS-METHODS: get_gui RETURNING VALUE(sdf) TYPE REF TO lif_foo.
  ENDCLASS.
  CLASS lcl_bar IMPLEMENTATION.
    METHOD get_gui.
    ENDMETHOD.
  ENDCLASS.

  START-OF-SELECTION.
    lcl_bar=>get_gui( )->go_home( ).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("call method from super class", () => {
    const abap = `
CLASS lcl_foo DEFINITION.
  PUBLIC SECTION.
    METHODS: name.
ENDCLASS.
CLASS lcl_foo IMPLEMENTATION.
  METHOD name.
  ENDMETHOD.
ENDCLASS.
CLASS lcl_bar DEFINITION INHERITING FROM lcl_foo.
ENDCLASS.
CLASS lcl_bar IMPLEMENTATION.
ENDCLASS.
START-OF-SELECTION.
  DATA bar TYPE REF TO lcl_bar.
  bar->name( ).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("no errors from dynamic", () => {
    const abap = `
  DATA rv_result TYPE i.
  CALL METHOD ('CL_APJ_SCP_TOOLS')=>('IS_RESTART_REQUIRED')
    RECEIVING
      restart_required = rv_result.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("no errors from dynamic", () => {
    const abap = `
CLASS lcl_viewer DEFINITION.
  PUBLIC SECTION.
    METHODS: show_callstack.
ENDCLASS.
CLASS lcl_viewer IMPLEMENTATION.
  METHOD show_callstack.
  ENDMETHOD.
ENDCLASS.
CLASS lcl_bar DEFINITION.
  PUBLIC SECTION.
    METHODS:
      goto_callstack,
      get_exception_viewer
        RETURNING
          VALUE(ro_sdf) TYPE REF TO lcl_viewer.
ENDCLASS.
CLASS lcl_bar IMPLEMENTATION.
  METHOD get_exception_viewer.
  ENDMETHOD.
  METHOD goto_callstack.
    get_exception_viewer( )->show_callstack( ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("constructors always exists", () => {
    const abap = `
CLASS lcl_super DEFINITION.
ENDCLASS.
CLASS lcl_super IMPLEMENTATION.
ENDCLASS.
CLASS lcl_bar DEFINITION INHERITING FROM lcl_super .
  PUBLIC SECTION.
    METHODS:
      constructor.
ENDCLASS.
CLASS lcl_bar IMPLEMENTATION.
  METHOD constructor.
    super->constructor( ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("constructor via CALL METHOD, typical for exception classes", () => {
    const abap = `
CLASS lcl_super DEFINITION.
ENDCLASS.
CLASS lcl_super IMPLEMENTATION.
ENDCLASS.
CLASS lcl_bar DEFINITION INHERITING FROM lcl_super .
  PUBLIC SECTION.
    METHODS:
      constructor.
ENDCLASS.
CLASS lcl_bar IMPLEMENTATION.
  METHOD constructor.
    CALL METHOD SUPER->CONSTRUCTOR.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("chained call, ls_foo-stage->rm( )", () => {
    const abap = `
CLASS lcl_foo DEFINITION.
  PUBLIC SECTION.
    METHODS: rm.
ENDCLASS.
CLASS lcl_foo IMPLEMENTATION.
  METHOD rm.
  ENDMETHOD.
ENDCLASS.
CLASS lcl_bar DEFINITION.
  PUBLIC SECTION.
    METHODS:
      run.
ENDCLASS.
CLASS lcl_bar IMPLEMENTATION.
  METHOD run.
    TYPES: BEGIN OF ty_foo,
             stage TYPE REF TO lcl_foo,
           END OF ty_foo.
    DATA ls_foo TYPE ty_foo.

    ls_foo-stage->rm( ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("chained interface attribute access", () => {
    const abap = `
INTERFACE lif_value.
  DATA value TYPE c LENGTH 20 READ-ONLY.
ENDINTERFACE.

INTERFACE lif_properties.
  DATA task TYPE REF TO lif_value READ-ONLY.
ENDINTERFACE.

INTERFACE lif_receiver.
  METHODS properties
    RETURNING VALUE(result) TYPE REF TO lif_properties.
ENDINTERFACE.

CLASS lcl_repro DEFINITION.
  PUBLIC SECTION.
    METHODS run
      IMPORTING receiver TYPE REF TO lif_receiver.
ENDCLASS.

CLASS lcl_repro IMPLEMENTATION.
  METHOD run.
    DATA task TYPE c LENGTH 20.

    " False positive: Incompatible types
    task = receiver->properties( )->task->value.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("chained call, component not found", () => {
    const abap = `
CLASS lcl_bar DEFINITION.
  PUBLIC SECTION.
    METHODS:
      run.
ENDCLASS.
CLASS lcl_bar IMPLEMENTATION.
  METHOD run.
    TYPES: BEGIN OF ty_foo,
             stage TYPE i,
           END OF ty_foo.
    DATA ls_foo TYPE ty_foo.

    ls_foo-unkown_field->rm( ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.contain("unkown_field", "Got: \"" + issues[0].getMessage() + "\"");
  });

  it("no error for void structures", () => {
    const abap = `
CLASS lcl_bar DEFINITION.
  PUBLIC SECTION.
    METHODS:
      run.
ENDCLASS.
CLASS lcl_bar IMPLEMENTATION.
  METHOD run.
    DATA ls_foo TYPE sdfsdfdfsfdsfsd.
    ls_foo-not_found->rm( ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("NEW starts chain", () => {
    const abap = `
CLASS lcl_bar DEFINITION.
  PUBLIC SECTION.
    METHODS:
      run.
ENDCLASS.
CLASS lcl_bar IMPLEMENTATION.
  METHOD run.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  NEW lcl_bar( )->run( ).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("Voided class should not give error", () => {
    const abap = `NEW cl_foobar( )->run( ).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("Voided class should not give error, 2", () => {
    const abap = `DATA(lo_instance) = cl_oo_factory=>create_instance( ).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("built-in lines( )", () => {
    const abap = `
DATA lt_bar TYPE STANDARD TABLE OF string.
DATA(result) = lines( lt_bar ).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("built-in lines( ) after REDUCE", () => {
    const abap = `
DATA it TYPE STANDARD TABLE OF i WITH EMPTY KEY.
DATA rv TYPE i.
rv = REDUCE i( INIT s = 0 FOR x IN it NEXT s = s + x ) / lines( it ).`;
    const reg = new Registry().addFile(new MemoryFile("zfoobar.prog.abap", abap)).parse();
    const result = new SyntaxLogic(reg, getABAPObjects(reg)[0]).run();

    expect(result.issues.length).to.equals(0);

    const references: IReference[] = [];
    const visit = (node: ReturnType<typeof result.spaghetti.getTop>): void => {
      references.push(...node.getData().references);
      for (const child of node.getChildren()) {
        visit(child);
      }
    };
    visit(result.spaghetti.getTop());
    const lines = references.filter(r => r.referenceType === ReferenceType.BuiltinMethodReference
      && r.position.getName().toUpperCase() === "LINES");
    expect(lines.length).to.equals(1);
  });

  it("NEW #( ) into a data reference, inferred type reference", () => {
    const abap = `
TYPES: BEGIN OF ty_ann, a TYPE i, END OF ty_ann.
TYPES: BEGIN OF ty, annotations TYPE REF TO ty_ann, END OF ty.
DATA result TYPE ty.
DATA r2 TYPE REF TO ty_ann.
DATA r3 TYPE REF TO i.
result-annotations = NEW #( a = 3 ).
r2 = NEW #( a = 3 ).
r3 = NEW #( 4 ).`;
    const reg = new Registry().addFile(new MemoryFile("zfoobar.prog.abap", abap)).parse();
    const result = new SyntaxLogic(reg, getABAPObjects(reg)[0]).run();

    expect(result.issues.length).to.equals(0);

    const references: IReference[] = [];
    const visit = (node: ReturnType<typeof result.spaghetti.getTop>): void => {
      references.push(...node.getData().references);
      for (const child of node.getChildren()) {
        visit(child);
      }
    };
    visit(result.spaghetti.getTop());
    const inferred = references.filter(r => r.referenceType === ReferenceType.InferredType
      && r.position.getName() === "#");
    expect(inferred.length).to.equals(3);
    for (const r of inferred) {
      expect(r.resolved).to.be.instanceof(TypedIdentifier);
      expect((r.resolved as TypedIdentifier).getType()).to.be.instanceof(DataReference);
    }
  });

  it("CONV #( ) at a generic parameter, inferred type of #", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS clike IMPORTING val TYPE clike.
    CLASS-METHODS csequence IMPORTING val TYPE csequence.
    CLASS-METHODS xsequence IMPORTING val TYPE xsequence.
    CLASS-METHODS numeric IMPORTING val TYPE numeric.
    CLASS-METHODS simple IMPORTING val TYPE simple.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD clike.
  ENDMETHOD.
  METHOD csequence.
  ENDMETHOD.
  METHOD xsequence.
  ENDMETHOD.
  METHOD numeric.
  ENDMETHOD.
  METHOD simple.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  DATA lv_char TYPE c LENGTH 10.
  DATA lv_hex TYPE x LENGTH 4.
  DATA lv_int TYPE i.
  lcl=>clike( CONV #( lv_char ) ).
  lcl=>csequence( CONV #( lv_char ) ).
  lcl=>xsequence( CONV #( lv_hex ) ).
  lcl=>numeric( CONV #( lv_int ) ).
  lcl=>simple( CONV #( lv_char ) ).`;
    const reg = new Registry().addFile(new MemoryFile("zfoobar.prog.abap", abap)).parse();
    const result = new SyntaxLogic(reg, getABAPObjects(reg)[0]).run();

    expect(result.issues.length).to.equals(0);

    const references: IReference[] = [];
    const visit = (node: ReturnType<typeof result.spaghetti.getTop>): void => {
      references.push(...node.getData().references);
      for (const child of node.getChildren()) {
        visit(child);
      }
    };
    visit(result.spaghetti.getTop());
    const typeAtRow = (row: number) => {
      const found = references.filter(r => r.referenceType === ReferenceType.InferredType
        && r.position.getName() === "#"
        && r.position.getStart().getRow() === row);
      expect(found.length).to.equals(1);
      return (found[0].resolved as TypedIdentifier).getType();
    };
    expect(typeAtRow(27)).to.be.instanceof(StringType);
    expect(typeAtRow(28)).to.be.instanceof(StringType);
    expect(typeAtRow(29)).to.be.instanceof(XStringType);
    expect(typeAtRow(30)).to.be.instanceof(DecFloat34Type);
    // other generic types keep the type of the argument
    expect(typeAtRow(31)).to.be.instanceof(CharacterType);
  });

  it("MODIFY itab FROM VALUE #( ) TRANSPORTING WHERE, inferred type of #", () => {
    const abap = `
TYPES: BEGIN OF ty_row,
         key1   TYPE c LENGTH 10,
         key2   TYPE c LENGTH 4,
         key3   TYPE c LENGTH 2,
         field1 TYPE c LENGTH 1,
         field2 TYPE c LENGTH 1,
         field3 TYPE c LENGTH 1,
         field4 TYPE c LENGTH 1,
       END OF ty_row.
DATA lt_rows TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY.
DATA ls_row TYPE ty_row.
MODIFY lt_rows FROM VALUE #( )
           TRANSPORTING field1 field2 field3 field4
           WHERE key1 = ls_row-key1
             AND key2 = ls_row-key2
             AND key3 = ls_row-key3.`;
    const reg = new Registry().addFile(new MemoryFile("zfoobar.prog.abap", abap)).parse();
    const result = new SyntaxLogic(reg, getABAPObjects(reg)[0]).run();

    expect(result.issues.length).to.equals(0);

    const references: IReference[] = [];
    const visit = (node: ReturnType<typeof result.spaghetti.getTop>): void => {
      references.push(...node.getData().references);
      for (const child of node.getChildren()) {
        visit(child);
      }
    };
    visit(result.spaghetti.getTop());
    const inferred = references.filter(r => r.referenceType === ReferenceType.InferredType
      && r.position.getName() === "#");
    expect(inferred.length).to.equals(1);
    const type = (inferred[0].resolved as TypedIdentifier).getType();
    expect(type).to.be.instanceof(StructureType);
    expect(type.getQualifiedName()?.toUpperCase()).to.equal("TY_ROW");
  });

  it("built-in to_upper", () => {
    const abap = `
DATA(result) = to_upper( |bar| ).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("built-in to_lower", () => {
    const abap = `
DATA(result) = to_lower( |bar| ).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("built-in to_lower, xstring method result", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS bar RETURNING VALUE(xstr) TYPE xstring.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD bar.
    WRITE to_lower( lcl=>bar( ) ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("infer type via NEW", () => {
    const abap = `
  CLASS lcl_bar DEFINITION.
  ENDCLASS.
  CLASS lcl_bar IMPLEMENTATION.
  ENDCLASS.
  DATA mo_moo TYPE REF TO lcl_bar.
  mo_moo = NEW #( ).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("attribute from super class", () => {
    const abap = `
CLASS lcl_foo DEFINITION.
  PUBLIC SECTION.
    DATA: int TYPE i.
ENDCLASS.
CLASS lcl_foo IMPLEMENTATION.
ENDCLASS.
CLASS lcl_bar DEFINITION INHERITING FROM lcl_foo.
ENDCLASS.
CLASS lcl_bar IMPLEMENTATION.
ENDCLASS.
DATA mo_moo TYPE REF TO lcl_bar.
DATA(target) = mo_moo->int.
`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("attribute from super class 2", () => {
    const abap = `
CLASS lcl_abapgit_xml DEFINITION.
  PUBLIC SECTION.
    DATA: mi_ixml TYPE REF TO lcl_abapgit_xml.
    METHODS run RETURNING VALUE(ref) TYPE REF TO lcl_abapgit_xml.
ENDCLASS.
CLASS lcl_abapgit_xml IMPLEMENTATION.
  METHOD run.
  ENDMETHOD.
ENDCLASS.

CLASS ltcl_xml_concrete DEFINITION INHERITING FROM lcl_abapgit_xml.
ENDCLASS.
CLASS ltcl_xml_concrete IMPLEMENTATION.
ENDCLASS.

CLASS ltcl_test DEFINITION.
  PRIVATE SECTION.
    METHODS run.
    DATA: mo_xml TYPE REF TO ltcl_xml_concrete.
ENDCLASS.
CLASS ltcl_test IMPLEMENTATION.
  METHOD run.
    DATA li_bar TYPE REF TO lcl_abapgit_xml.
    li_bar = mo_xml->mi_ixml->run( ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("Constant from interface", () => {
    const abap = `
INTERFACE lif_bar.
  CONSTANTS moo TYPE i VALUE 1.
ENDINTERFACE.

START-OF-SELECTION.
  WRITE lif_bar=>moo.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("Inline DATA in voided call", () => {
    const abap = `
  DATA lt_list TYPE STANDARD TABLE OF string.
  cl_salv_table=>factory(
    IMPORTING
      r_salv_table = DATA(lo_alv)
    CHANGING
      t_table      = lt_list ).
  lo_alv->get_functions( )->set_all( ).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("method EXPORTING", () => {
    const abap = `
CLASS lcl_exporting DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS: run
      EXPORTING ev_bar TYPE i.
ENDCLASS.
CLASS lcl_exporting IMPLEMENTATION.
  METHOD run.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  DATA int TYPE i.
  lcl_exporting=>run( IMPORTING ev_bar = int ).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("method parameter name with escaping identifier", () => {
    const abap = `
CLASS lcl_importing DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS: run
      IMPORTING iv_bar TYPE i.
ENDCLASS.
CLASS lcl_importing IMPLEMENTATION.
  METHOD run.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  DATA int TYPE i.
  lcl_importing=>run( EXPORTING !iv_bar = int ).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("method argument with escaping identifier", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS bar IMPORTING moo TYPE i.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD bar.
    DATA val TYPE i.
    bar( moo = !val ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("method EXPORTING result written in implementation", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS bar EXPORTING res TYPE c.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD bar.
    WRITE 'sdf' TO res.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("error, method parameter does not exist", () => {
    const abap = `
CLASS lcl_bar DEFINITION.
  PUBLIC SECTION.
    METHODS method.
ENDCLASS.
CLASS lcl_bar IMPLEMENTATION.
  METHOD method.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  DATA mo_moo TYPE REF TO lcl_bar.
  mo_moo = NEW #( ).
  mo_moo->method( something = 'no' ).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage().toLowerCase()).to.contain("something");
  });

  for (const [formal, actual] of [["IMPORTING", "EXPORTING"], ["EXPORTING", "IMPORTING"], ["CHANGING", "CHANGING"]]) {
    it("unknown parameter highlights its own name, " + actual, () => {
      const abap = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS run ${formal} first TYPE i.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD run.
  ENDMETHOD.
ENDCLASS.
START-OF-SELECTION.
  DATA n TYPE i.
  lcl=>run( ${actual} first = n
            unknown = n ).`;
      const issues = runProgram(abap);
      expect(issues.length).to.equal(1);
      expect(issues[0].getMessage()).to.contain('"UNKNOWN" does not exist');
      expect(issues[0].getStart().getRow()).to.equal(12);
      expect(issues[0].getStart().getCol()).to.equal(13);
    });

    it("incompatible parameter highlights its own name, " + actual, () => {
      const abap = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS run ${formal} first TYPE i second TYPE REF TO object.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD run.
  ENDMETHOD.
ENDCLASS.
START-OF-SELECTION.
  DATA n TYPE i.
  lcl=>run( ${actual} first = n
            second = n ).`;
      const issues = runProgram(abap);
      expect(issues.length).to.equal(1);
      expect(issues[0].getMessage()).to.equal("Method parameter type not compatible, SECOND");
      expect(issues[0].getStart().getRow()).to.equal(12);
      expect(issues[0].getStart().getCol()).to.equal(13);
    });
  }

  it("error, method importing parameter supplied twice", () => {
    const abap = `
CLASS lcl_bar DEFINITION.
  PUBLIC SECTION.
    METHODS method IMPORTING value TYPE i.
ENDCLASS.
CLASS lcl_bar IMPLEMENTATION.
  METHOD method.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  DATA object TYPE REF TO lcl_bar.
  object->method( value = 1 VALUE = 2 ).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.equal("Method parameter \"VALUE\" is supplied more than once");
  });

  it("error, method exporting parameter supplied twice", () => {
    const abap = `
CLASS lcl_bar DEFINITION.
  PUBLIC SECTION.
    METHODS method EXPORTING value TYPE i.
ENDCLASS.
CLASS lcl_bar IMPLEMENTATION.
  METHOD method.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  DATA object TYPE REF TO lcl_bar.
  DATA result TYPE i.
  object->method( IMPORTING value = result value = result ).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.equal("Method parameter \"VALUE\" is supplied more than once");
  });

  it("error, function module exporting parameter supplied twice", () => {
    const abap = `
DATA a TYPE i.
CALL FUNCTION 'ZFOO'
  EXPORTING
    p1 = a
    P1 = a.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.equal("Function module parameter \"P1\" is supplied more than once");
    expect(issues[0].getStart().getRow()).to.equal(6);
  });

  it("error, function module importing, changing and tables parameter supplied twice", () => {
    const abap = `
DATA a TYPE i.
DATA tab TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
CALL FUNCTION 'ZFOO' DESTINATION 'NONE'
  IMPORTING
    p1 = a
    p1 = a
  TABLES
    p2 = tab
    p2 = tab
  CHANGING
    p3 = a
    p3 = a.`;
    const issues = runProgram(abap);
    expect(issues.map(i => i.getMessage())).to.deep.equal([
      "Function module parameter \"P1\" is supplied more than once",
      "Function module parameter \"P2\" is supplied more than once",
      "Function module parameter \"P3\" is supplied more than once"]);
  });

  it("function module parameter names with dashes, checked at runtime only", () => {
    const abap = `
DATA g_variant TYPE i.
DATA gx_variant TYPE i.
CALL FUNCTION 'ANY_FUNCTION'
  EXPORTING is_variant = g_variant
  IMPORTING es-variant = gx_variant
            es-other = gx_variant
  EXCEPTIONS not_found = 2.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("error, function module parameter with dashes supplied twice", () => {
    const abap = `
DATA a TYPE i.
CALL FUNCTION 'ZFOO'
  IMPORTING
    es-variant = a
    ES-VARIANT = a.`;
    const issues = runProgram(abap);
    expect(issues.map(i => i.getMessage())).to.deep.equal([
      "Function module parameter \"ES-VARIANT\" is supplied more than once"]);
  });

  it("error, function module exception supplied twice", () => {
    const abap = `
CALL FUNCTION 'ZFOO'
  EXCEPTIONS
    not_found = 1
    NOT_FOUND = 2
    OTHERS = 3.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.equal("Exception \"NOT_FOUND\" is supplied more than once");
  });

  it("ok, same function module parameter name in different sections", () => {
    const abap = `
DATA a TYPE i.
CALL FUNCTION 'ZFOO'
  EXPORTING
    p1 = a
  IMPORTING
    p1 = a
  CHANGING
    p1 = a
  EXCEPTIONS
    p1 = 1.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("error, no importing parameters", () => {
    const abap = `
CLASS lcl_bar DEFINITION.
  PUBLIC SECTION.
    METHODS method.
ENDCLASS.
CLASS lcl_bar IMPLEMENTATION.
  METHOD method.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  DATA mo_moo TYPE REF TO lcl_bar.
  mo_moo = NEW #( ).
  mo_moo->method( 123 ).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage().toLowerCase()).to.contain("no importing parameters");
  });

  it("method must have RETURNING", () => {
    const abap = `
CLASS lcl_bar DEFINITION.
  PUBLIC SECTION.
    METHODS method.
ENDCLASS.
CLASS lcl_bar IMPLEMENTATION.
  METHOD method.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  DATA mo_moo TYPE REF TO lcl_bar.
  DATA int TYPE i.
  mo_moo = NEW #( ).
  int = mo_moo->method( ).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.contain("Method has no RETURNING value");
  });

  it("WHEN TYPE", () => {
    const abap = `
  DATA lo_bar TYPE REF TO object.
  CASE TYPE OF lo_bar.
    WHEN TYPE zcl_foobar.
    WHEN OTHERS.
  ENDCASE.
  `;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1); // global class not found
  });

  it("WHEN TYPE, ok", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    DATA foo TYPE string.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
ENDCLASS.

START-OF-SELECTION.
  DATA lo_artefact TYPE REF TO object.
  CASE TYPE OF lo_artefact.
    WHEN TYPE lcl INTO DATA(lo_lcl).
      WRITE lo_lcl->foo.
  ENDCASE.
  `;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("IS INSTANCE OF object, ok", () => {
    const abap = `
INTERFACE lif.
ENDINTERFACE.
START-OF-SELECTION.
  DATA ref TYPE REF TO object.
  DATA intf TYPE REF TO lif.
  ASSERT ref IS INSTANCE OF object.
  ASSERT intf IS NOT INSTANCE OF OBJECT.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("attribute with interface prefix", () => {
    const abap = `
INTERFACE lif_def.
  DATA foo TYPE c.
ENDINTERFACE.
CLASS lcl_bar DEFINITION.
  PUBLIC SECTION.
    INTERFACES: lif_def.
ENDCLASS.
CLASS lcl_bar IMPLEMENTATION.
ENDCLASS.

DATA foo TYPE REF TO lcl_bar.
DATA(bar) = foo->lif_def~foo.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("CASE, built-in function with named argument, 702", () => {
    const abap = `DATA foo TYPE string.
CASE to_upper( foo ).
  WHEN 'A'.
ENDCASE.`;
    const issues = runProgram(abap, [], Release.v702);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.contain("to_upper");
  });

  it("WHEN, built-in function with named argument, 702", () => {
    const abap = `DATA foo TYPE string.
CASE foo.
  WHEN to_lower( foo ).
ENDCASE.`;
    const issues = runProgram(abap, [], Release.v702);
    expect(issues.length).to.equals(1);
  });

  it("CASE, built-in function with named argument, 740sp02", () => {
    const abap = `DATA foo TYPE string.
CASE to_upper( foo ).
  WHEN foo.
ENDCASE.`;
    const issues = runProgram(abap, [], Release.v740sp02);
    expect(issues.length).to.equals(0);
  });

  it("CASE, built-in function with unnamed argument, 702", () => {
    const abap = `DATA foo TYPE string.
CASE strlen( foo ).
  WHEN strlen( foo ).
ENDCASE.`;
    const issues = runProgram(abap, [], Release.v702);
    expect(issues.length).to.equals(0);
  });

  it("CASE, local method named like a built-in function, 702", () => {
    const abap = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS to_upper RETURNING VALUE(rv) TYPE string.
    METHODS run.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD to_upper.
  ENDMETHOD.
  METHOD run.
    CASE to_upper( ).
      WHEN 'A'.
    ENDCASE.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap, [], Release.v702);
    expect(issues.length).to.equals(0);
  });

  it("CASE, variable and nested built-in function in a method argument, 702", () => {
    const abap = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS get IMPORTING iv TYPE string RETURNING VALUE(rv) TYPE string.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD get.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  DATA foo TYPE string.
  CASE foo.
    WHEN lcl=>get( to_upper( foo ) ).
  ENDCASE.`;
    const issues = runProgram(abap, [], Release.v702);
    expect(issues.length).to.equals(0);
  });

  it("LOOP AT SCREEN, on 702", () => {
    const abap = `LOOP AT SCREEN.
    ENDLOOP.`;
    const issues = runProgram(abap, [], Release.v702);
    expect(issues.length).to.equals(0);
  });

  it("LOOP, 702", () => {
    const abap = `DATA tab TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
  DATA row TYPE string.
  LOOP AT tab INTO row FROM 3.
  ENDLOOP.`;
    const issues = runProgram(abap, [], Release.v702);
    expect(issues.length).to.equals(0);
  });

  it("data reference", () => {
    const abap = `TYPES: BEGIN OF ty_log,
  item TYPE i,
END OF ty_log.
DATA lr_log TYPE REF TO ty_log.
DATA(item) = lr_log->item.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("data reference, component not found in structure", () => {
    const abap = `TYPES: BEGIN OF ty_log,
  item TYPE i,
END OF ty_log.
DATA lr_log TYPE REF TO ty_log.
DATA(item) = lr_log->not_found.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
  });

  it("EXPORT DATABASE", () => {
    const abap = `DATA gt_data TYPE TABLE OF string.
EXPORT data = gt_data TO DATABASE indx(zr) ID 'TEST'.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("IMPORT DATABASE", () => {
    const abap = `DATA gt_data TYPE TABLE OF string.
IMPORT data = gt_data FROM DATABASE indx(zr) ID 'TEST'.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("FORM with TABLES", () => {
    const abap = `
DATA: BEGIN OF data_foo,
        moo TYPE i,
      END OF data_foo.
FORM foo TABLES i_where STRUCTURE data_foo.
  READ TABLE i_where INDEX 1 TRANSPORTING NO FIELDS.
ENDFORM.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("FORM with TABLES without structure", () => {
    const abap = `
FORM foo TABLES bar.
  READ TABLE bar INDEX 1 TRANSPORTING NO FIELDS.
ENDFORM.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("expect error, zsfsdfds=>lv_bar inside string template not defined", () => {
    const abap = `DATA(lv_url) = |{ zsfsdfds=>lv_bar }|.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.include("zsfsdfds");
  });

  it("expect error, zcl=>method not defined", () => {
    const abap = `
IF 2 = zcl=>method( ).
  WRITE 2.
ENDIF.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.include("zcl");
  });

  it("WRITE sy-tfill", () => {
    const abap = `WRITE sy-tfill.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("sy-sdfsdsdf not found", () => {
    const abap = `
    DATA tab TYPE STANDARD TABLE OF i.
    DESCRIBE TABLE tab LINES sy-sdfsdsdf.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.include("sdfsdsdf");
  });

  for (const addition of ["KIND", "OCCURS"]) {
    it(`DESCRIBE TABLE, undeclared ${addition} output`, () => {
      const issues = runProgram(`DATA tab TYPE STANDARD TABLE OF i.
DESCRIBE TABLE tab ${addition} missing_output.`);
      expect(issues.map(i => i.getMessage())).to.deep.equal(['"missing_output" not found, Target']);
    });
  }

  it("DESCRIBE TABLE, declared and inline KIND and OCCURS outputs", () => {
    const filename = "zfoobar.prog.abap";
    const abap = `DATA tab TYPE STANDARD TABLE OF i.
DATA table_kind TYPE c LENGTH 1.
DATA initial_size TYPE i.
DESCRIBE TABLE tab KIND table_kind OCCURS initial_size.
DESCRIBE TABLE tab OCCURS DATA(inline_size) KIND DATA(inline_kind).`;
    const reg = new Registry().addFile(new MemoryFile(filename, abap)).parse();
    const result = new SyntaxLogic(reg, getABAPObjects(reg)[0]).run();
    expect(result.issues.map(i => i.getMessage())).to.deep.equal([]);
    const definitions = result.spaghetti.listDefinitions(filename);
    expect(definitions.find(d => d.name === "INLINE_KIND")?.identifier.getType().toABAP()).to.equal("c LENGTH 1");
    expect(definitions.find(d => d.name === "INLINE_SIZE")?.identifier.getType().toABAP()).to.equal("i");
  });

  it("APPEND, expect class not found", () => {
    const abap = `
TYPES: BEGIN OF ty_tab,
         moo TYPE i,
       END OF ty_tab.
DATA tab TYPE STANDARD TABLE OF ty_tab.
APPEND VALUE #( moo = zcl_bsdfsd=>bar ) TO tab.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.include("zcl_bsdfsd");
  });

  it("INSERT, expect class not found", () => {
    const abap = `
TYPES: BEGIN OF ty_tab,
         moo TYPE i,
       END OF ty_tab.
DATA tab TYPE STANDARD TABLE OF ty_tab.
INSERT VALUE #( moo = zcl_bsdfsd=>bar ) INTO TABLE tab.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.include("zcl_bsdfsd");
  });

  it("APPEND CAST #", () => {
    const abap = `
  CLASS lcl_bar DEFINITION.
  ENDCLASS.
  CLASS lcl_bar IMPLEMENTATION.
  ENDCLASS.

  DATA lt_bar TYPE STANDARD TABLE OF REF TO lcl_bar.
  APPEND CAST #( NEW lcl_bar( ) ) TO lt_bar.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("APPEND INITIAL LINE ASSIGNING", () => {
    const abap = `
  DATA lt_bar TYPE STANDARD TABLE OF i.
  FIELD-SYMBOLS <lv_bar> LIKE LINE OF lt_bar.
  APPEND INITIAL LINE TO lt_bar ASSIGNING <lv_bar>.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("APPEND to field symbol", () => {
    const abap = `
TYPES: BEGIN OF ty_bar,
         tab TYPE STANDARD TABLE OF i WITH EMPTY KEY,
       END OF ty_bar.
FIELD-SYMBOLS <foo> TYPE ty_bar.
APPEND 2 TO <foo>-tab.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("APPEND void", () => {
    const abap = `
DATA lt_void TYPE somethingsomething.
APPEND 2 TO lt_void.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("move to class static", () => {
    const abap = `
CLASS lcl_bar DEFINITION.
  PUBLIC SECTION.
    CLASS-DATA data TYPE i.
ENDCLASS.
CLASS lcl_bar IMPLEMENTATION.
ENDCLASS.

lcl_bar=>data = 2.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("move to voided", () => {
    const abap = `cl_void=>data = 2.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("multi level aliases via interfaces", () => {
    const abap = `
INTERFACE if_toptop.
  METHODS bar.
ENDINTERFACE.

INTERFACE if_top.
  INTERFACES if_toptop.
  ALIASES bar FOR if_toptop~bar.
ENDINTERFACE.

INTERFACE if_sub.
  INTERFACES if_top.
  ALIASES bar FOR if_top~bar.
ENDINTERFACE.

DATA moo TYPE REF TO if_sub.
moo->bar( ).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("with syntax errors", () => {
    const abap = `
INTERFACE lif_foo.
  METHODS bar.
  sfsdfsdfsfs
ENDINTERFACE.

FORM fffds.
  DATA li_sdf TYPE REF TO lif_foo.
  li_sdf->bar( ).
  li_sdf->expect_error( ).
ENDFORM.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.contain("expect_error");
  });

  it("expect error", () => {
    const abap = `WRITE zif_sdfsd=>sdfsd.`;

    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
  });

  it("multi level CONSTANTS aliases via interfaces", () => {
    const abap = `
INTERFACE if_top.
  CONSTANTS bar TYPE i VALUE 1.
ENDINTERFACE.

INTERFACE if_sub.
  INTERFACES if_top.
  ALIASES bar FOR if_top~bar.
ENDINTERFACE.

WRITE if_sub=>bar.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equals(undefined);
  });

  describe("aliases of superclasses, inheritance and visibility", () => {
    const intf = {
      filename: "zif_demo.intf.abap",
      contents: `
INTERFACE zif_demo PUBLIC.
  CONSTANTS run TYPE string VALUE 'X'.
  TYPES ty_foo TYPE i.
ENDINTERFACE.`,
    };

    function parent(section: string, aliases: string) {
      return {
        filename: "zcl_parent.clas.abap",
        contents: `
CLASS zcl_parent DEFINITION PUBLIC CREATE PUBLIC.
  PUBLIC SECTION.
    INTERFACES zif_demo.
    ${section === "PUBLIC" ? aliases : ""}
  ${section === "PUBLIC" ? "" : section + " SECTION.\n    " + aliases}
ENDCLASS.

CLASS zcl_parent IMPLEMENTATION.
ENDCLASS.`,
      };
    }

    function child(aliases: string) {
      return {
        filename: "zcl_child.clas.abap",
        contents: `
CLASS zcl_child DEFINITION PUBLIC INHERITING FROM zcl_parent CREATE PUBLIC.
  PUBLIC SECTION.
    ${aliases}
ENDCLASS.

CLASS zcl_child IMPLEMENTATION.
ENDCLASS.`,
      };
    }

    it("subclass redeclares private constant alias of superclass", () => {
      const issues = runMulti([
        intf,
        parent("PRIVATE", "ALIASES run FOR zif_demo~run."),
        child("ALIASES run FOR zif_demo~run.")]);
      expect(issues[0]?.getMessage()).to.equals(undefined);
    });

    it("subclass redeclares private type alias of superclass", () => {
      const issues = runMulti([
        intf,
        parent("PRIVATE", "ALIASES ty_foo FOR zif_demo~ty_foo."),
        child("ALIASES ty_foo FOR zif_demo~ty_foo.")]);
      expect(issues[0]?.getMessage()).to.equals(undefined);
    });

    it("subclass redeclares private alias of grandparent, via superclass without own aliases", () => {
      const middle = {
        filename: "zcl_middle.clas.abap",
        contents: `
CLASS zcl_middle DEFINITION PUBLIC INHERITING FROM zcl_parent CREATE PUBLIC.
ENDCLASS.

CLASS zcl_middle IMPLEMENTATION.
ENDCLASS.`,
      };
      const issues = runMulti([
        intf,
        parent("PRIVATE", "ALIASES run FOR zif_demo~run."),
        middle,
        {
          filename: "zcl_child.clas.abap",
          contents: `
CLASS zcl_child DEFINITION PUBLIC INHERITING FROM zcl_middle CREATE PUBLIC.
  PUBLIC SECTION.
    ALIASES run FOR zif_demo~run.
ENDCLASS.

CLASS zcl_child IMPLEMENTATION.
ENDCLASS.`,
        }]);
      expect(issues[0]?.getMessage()).to.equals(undefined);
    });

    it("alias of superclass is still visible in subclass, public", () => {
      const issues = runMulti([
        intf,
        parent("PUBLIC", "ALIASES run FOR zif_demo~run."),
        {
          filename: "zcl_child.clas.abap",
          contents: `
CLASS zcl_child DEFINITION PUBLIC INHERITING FROM zcl_parent CREATE PUBLIC.
  PUBLIC SECTION.
    METHODS foo.
ENDCLASS.

CLASS zcl_child IMPLEMENTATION.
  METHOD foo.
    WRITE run.
  ENDMETHOD.
ENDCLASS.`,
        }]);
      expect(issues[0]?.getMessage()).to.equals(undefined);
    });

    it("alias of superclass is still visible in subclass, protected", () => {
      const issues = runMulti([
        intf,
        parent("PROTECTED", "ALIASES run FOR zif_demo~run."),
        {
          filename: "zcl_child.clas.abap",
          contents: `
CLASS zcl_child DEFINITION PUBLIC INHERITING FROM zcl_parent CREATE PUBLIC.
  PUBLIC SECTION.
    METHODS foo.
ENDCLASS.

CLASS zcl_child IMPLEMENTATION.
  METHOD foo.
    WRITE run.
  ENDMETHOD.
ENDCLASS.`,
        }]);
      expect(issues[0]?.getMessage()).to.equals(undefined);
    });

    it("error, subclass redeclares public alias of superclass", () => {
      const issues = runMulti([
        intf,
        parent("PUBLIC", "ALIASES run FOR zif_demo~run."),
        child("ALIASES run FOR zif_demo~run.")]);
      expect(issues[0]?.getMessage()).to.contain("already defined");
    });

    it("error, subclass redeclares protected alias of superclass", () => {
      const issues = runMulti([
        intf,
        parent("PROTECTED", "ALIASES run FOR zif_demo~run."),
        child("ALIASES run FOR zif_demo~run.")]);
      expect(issues[0]?.getMessage()).to.contain("already defined");
    });

    it("error, same alias declared twice in the same class", () => {
      const issues = runMulti([
        intf,
        {
          filename: "zcl_parent.clas.abap",
          contents: `
CLASS zcl_parent DEFINITION PUBLIC CREATE PUBLIC.
  PUBLIC SECTION.
    INTERFACES zif_demo.
    ALIASES run FOR zif_demo~run.
  PRIVATE SECTION.
    ALIASES run FOR zif_demo~run.
ENDCLASS.

CLASS zcl_parent IMPLEMENTATION.
ENDCLASS.`,
        }]);
      expect(issues[0]?.getMessage()).to.contain("already defined");
    });
  });

  it("Table with header line", () => {
    const abap = `
TYPES: BEGIN OF ty_structure,
         bar TYPE string,
       END OF ty_structure.
DATA bar TYPE TABLE OF ty_structure WITH HEADER LINE.
WRITE bar-bar.
`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("Table with header line, voided", () => {
    const abap = `
DATA bar TYPE TABLE OF voided_void WITH HEADER LINE.
WRITE bar-bar.
`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("Table with header line, WRITE TO component", () => {
    const abap = `
DATA tab TYPE STANDARD TABLE OF voided WITH HEADER LINE.
WRITE 'sdf' TO tab-bar.
`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("LIKE DDIC structure, 2", () => {
    const xml = `
    <?xml version="1.0" encoding="utf-8"?>
    <abapGit version="v1.0.0" serializer="LCL_OBJECT_TABL" serializer_version="v1.0.0">
     <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
      <asx:values>
       <DD02V>
        <TABNAME>SDF</TABNAME>
        <DDLANGUAGE>E</DDLANGUAGE>
        <TABCLASS>INTTAB</TABCLASS>
        <DDTEXT>sdf</DDTEXT>
        <EXCLASS>1</EXCLASS>
       </DD02V>
       <DD03P_TABLE>
        <DD03P>
         <TABNAME>SDF</TABNAME>
         <FIELDNAME>STR</FIELDNAME>
         <DDLANGUAGE>E</DDLANGUAGE>
         <POSITION>0001</POSITION>
         <ADMINFIELD>0</ADMINFIELD>
         <INTTYPE>C</INTTYPE>
         <INTLEN>000040</INTLEN>
         <DATATYPE>CHAR</DATATYPE>
         <LENG>000020</LENG>
         <MASK>  CHAR</MASK>
        </DD03P>
       </DD03P_TABLE>
      </asx:values>
     </asx:abap>
    </abapGit>
    `;
    const prog = `DATA foo LIKE sdf.`;
    const issues = runMulti([
      {filename: "sdf.tabl.xml", contents: xml},
      {filename: "zfoobar.prog.abap", contents: prog},
    ]);
    expect(issues.length).to.equals(0);
  });

  it("INCLUDE TYPE FROM ddic", () => {
    const abap = `
      TYPES BEGIN OF ty_file.
      INCLUDE TYPE ztab.
      TYPES END OF ty_file.`;
    const issues = runMulti([
      {filename: "ztab.tabl.xml", contents: ztab},
      {filename: "zfoobar.prog.abap", contents: abap},
    ]);
    expect(issues.length).to.equals(0);
  });

  it("LOOP at ddic type", () => {
    const abap = `
    DATA lt_cache TYPE STANDARD TABLE OF ztab WITH DEFAULT KEY.
    FIELD-SYMBOLS <ls_cache> LIKE LINE OF lt_cache.
    LOOP AT lt_cache ASSIGNING <ls_cache>.
      WRITE <ls_cache>-field1.
    ENDLOOP.`;
    const issues = runMulti([
      {filename: "ztab.tabl.xml", contents: ztab},
      {filename: "zfoobar.prog.abap", contents: abap},
    ]);
    expect(issues.length).to.equals(0);
  });

  it("OCCURS in a BEGIN always gives header lines?", () => {
    const abap = `
TYPES: BEGIN OF bar,
         foo TYPE c,
       END OF bar.

DATA BEGIN OF tables_tab OCCURS 10.
INCLUDE TYPE bar.
DATA END OF tables_tab.

tables_tab-foo = 'A'.
`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("WRITE to substring of OCCURS header line", () => {
    const abap = `
DATA: BEGIN OF dirlines OCCURS 5,
        text TYPE c LENGTH 10,
      END OF dirlines.
WRITE 'hello' TO dirlines(2).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("RANGES, with header line", () => {
    const abap = `
  RANGES foo FOR sy-mandt.
  foo-low = '123'.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("RANGES is not possible within classes", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS foo.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD foo.
    DATA int TYPE i.
    RANGES bar FOR int.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equals("RANGES is not allowed within classes");
  });

  it("FORM TABLES STRUCTURE, contains header line", () => {
    const abap = `
DATA: BEGIN OF stru,
        foo TYPE string,
      END OF stru.
FORM bar TABLES tab STRUCTURE stru.
  WRITE tab-foo.
ENDFORM.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("WRITE sy-msgty.", () => {
    const abap = `WRITE sy-msgty.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("Reference to data type defined locally", () => {
    const abap = `
    TYPES ztype TYPE c LENGTH 1.
    DATA sdf TYPE REF TO ztype.
    sdf = NEW ztype( abap_true ).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("is_pair not defined, expect error", () => {
    const abap = `
    DATA: lv_distance TYPE i.
    lv_distance = 2 - is_pair-distance.
    `;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.include("is_pair");
  });

  it("CASE for not defined variable", () => {
    const abap = `
CASE something.
  WHEN 'A'.
  WHEN OTHERS.
ENDCASE.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.include("something");
  });

  it("DO for not defined variable", () => {
    const abap = `
DO something TIMES.
  WRITE 'bar'.
ENDDO.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.include("something");
  });

  it("substring", () => {
    const abap = `
    DATA mv_compressed TYPE string.
    WRITE mv_compressed(something).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.include("something");
  });

  it("offset", () => {
    const abap = `
    DATA mv_compressed TYPE string.
    WRITE mv_compressed+something.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.include("something");
  });

  it("READ TABLE INTO something", () => {
    const abap = `
  DATA tab TYPE STANDARD TABLE OF string.
  READ TABLE tab INDEX 1 INTO something.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.include("something");
  });

  it("CONCATENATE INTO something", () => {
    const abap = `CONCATENATE 'a' 'b' INTO something.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.include("something");
  });

  it("CALL FUNCTION sometthing", () => {
    const abap = `
    CALL FUNCTION 'MOO'
      EXPORTING
        bar = something.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.include("something");
  });

  it("CLEAR something", () => {
    const abap = `CLEAR something.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.include("something");
  });

  it("PERFORM something, USING", () => {
    const abap = `
    FORM foo USING bar.
    ENDFORM.
    PERFORM foo USING something.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.include("something");
  });

  it("PERFORM something, CHANGING", () => {
    const abap = `
    FORM foo CHANGING bar foo.
    ENDFORM.
    DATA lv_bar.
    PERFORM foo CHANGING lv_bar something.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.include("something");
  });

  it("PERFORM something, CHANGING, dynamic", () => {
    const abap = `
    FORM foo CHANGING bar foo.
    ENDFORM.
    DATA lv_bar.
    PERFORM ('FOO') CHANGING lv_bar something.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.include("something");
  });

  it("INDEX something", () => {
    const abap = `
    DATA tab TYPE STANDARD TABLE OF string.
    DATA val TYPE string.
    READ TABLE tab INDEX something INTO val.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.include("something");
  });

  it("ASSIGNING <something>", () => {
    const abap = `
    DATA tab TYPE STANDARD TABLE OF string.
    LOOP AT tab ASSIGNING <something>.
      WRITE 'bar'.
    ENDLOOP.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.include("<something>");
  });

  it("call method, something", () => {
    const abap = `cl_foo=>bar( RECEIVING out = something ).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.include("something");
  });

  it("CATCH INTO something", () => {
    const abap = `
    TRY.
      CATCH cx_errror INTO something.
    ENDTRY.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.include("something");
  });

  it("CALL METHOD something->", () => {
    const abap = `CALL METHOD something->('BLAH').`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.include("something");
  });

  it("READ TABLE ASSIGNING ssomething", () => {
    const abap = `
    DATA tab TYPE STANDARD TABLE OF string.
    READ TABLE tab ASSIGNING <something> INDEX 1.
    `;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.include("<something>");
  });

  it("DELETE tab something", () => {
    const abap = `
    DATA tab TYPE STANDARD TABLE OF string.
    DELETE tab WHERE table_line = something.
    `;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.include("something");
  });

  it("LOOP AT WHERE something", () => {
    const abap = `
    DATA lt_remote TYPE STANDARD TABLE OF string.
    LOOP AT lt_remote TRANSPORTING NO FIELDS WHERE table_line = something.
    ENDLOOP.
    `;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.include("something");
  });

  it("WHEN something", () => {
    const abap = `
    CASE |bar|.
      WHEN something.
    ENDCASE.
    `;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.include("something");
  });

  it("CREATE DATA something", () => {
    const abap = `CREATE DATA something TYPE REF TO ('SFSDFS').`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.include("something");
  });

  it("SPLIT INTO TABLE something", () => {
    const abap = `SPLIT |foobar| AT |sdf| INTO TABLE something.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.include("something");
  });

  it("CALL METHOD with dynamic, expect error", () => {
    const abap = `
  DATA ref TYPE REF TO object.
  CALL METHOD ref->('METHOD')
    RECEIVING
      result = something.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.include("something");
  });

  it("BOOLC, something", () => {
    const abap = `WRITE boolc( something = |sdf| ).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.include("something");
  });

  it("ok, bit-set( ) and boolx( )", () => {
    const abap = `
    DATA i TYPE i.
    DATA x TYPE xstring.
    x = bit-set( 1 ).
    x = bit-set( val = i ).
    x = boolx( bool = i = 1 bit = 1 ).
    x = boolx( bool = i = 1 ).
    x = boolx( bool = i IS INITIAL ).
    x = bit-set( i ) BIT-AND boolx( bool = i = 1 ).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("bit-set( ), the argument is checked", () => {
    const abap = `
    DATA x TYPE xstring.
    x = bit-set( something ).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.include("something");
  });

  it("boolx( ), the logical expression is checked", () => {
    const abap = `
    DATA x TYPE xstring.
    x = boolx( bool = something = 1 ).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.include("something");
  });

  it("boolx( ), the bit is checked", () => {
    const abap = `
    DATA i TYPE i.
    DATA x TYPE xstring.
    x = boolx( bool = i = 1 bit = something ).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.include("something");
  });

  it("ok, BIT-NOT bit-set( ) and BIT-NOT boolx( ) next to another operand", () => {
    const abap = `
    DATA a TYPE x LENGTH 2 VALUE 'F0F0'.
    DATA x TYPE xstring.
    x = BIT-NOT bit-set( 4 ) BIT-AND a.
    x = a BIT-AND BIT-NOT boolx( bool = 1 = 1 bit = 3 ).
    x = a BIT-AND ( BIT-NOT bit-set( 3 ) ).
    x = BIT-NOT boolx( bool = 1 = 1 ) BIT-OR BIT-NOT bit-set( val = 2 ).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("ok, BIT-NOT repeated before an operand", () => {
    const abap = `
    DATA a TYPE x LENGTH 2 VALUE 'F0F0'.
    DATA b TYPE x LENGTH 1 VALUE '3C'.
    DATA s TYPE xstring.
    s = BIT-NOT BIT-NOT a.
    s = BIT-NOT BIT-NOT BIT-NOT a.
    s = a BIT-AND BIT-NOT BIT-NOT b.
    s = BIT-NOT BIT-NOT bit-set( 4 ) BIT-AND a.
    s = a BIT-OR BIT-NOT BIT-NOT boolx( bool = 1 = 1 bit = 3 ).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("BIT-NOT BIT-NOT bit-set( ) followed by BIT-AND, hex operand expected", () => {
    const abap = `
    DATA s TYPE string.
    DATA x TYPE xstring.
    x = BIT-NOT BIT-NOT bit-set( 1 ) BIT-AND s.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.equal("Operator only valid for XSTRING or HEX");
  });

  it("BIT-NOT bit-set( ) followed by BIT-AND, hex operand expected", () => {
    const abap = `
    DATA s TYPE string.
    DATA x TYPE xstring.
    x = BIT-NOT bit-set( 1 ) BIT-AND s.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.equal("Operator only valid for XSTRING or HEX");
  });

  it("bit-set( ) followed by BIT-AND, hex operand expected", () => {
    const abap = `
    DATA s TYPE string.
    DATA x TYPE xstring.
    x = bit-set( 1 ) BIT-AND s.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.equal("Operator only valid for XSTRING or HEX");
  });

  it("calculation, something", () => {
    const abap = `
    DATA lv_f TYPE f.
    lv_f = ( something / 2 ) * 100.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.include("something");
  });

  it("dynamic method call, something", () => {
    const abap = `CALL METHOD (something)=>bar.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.include("something");
  });

  it("SORT something", () => {
    const abap = `SORT something BY ('ABC').`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.include("something");
  });

  it("SELECT something", () => {
    const abap = `
    SELECT SINGLE * FROM bar INTO @DATA(sdf) WHERE field = @something.
    WRITE sdf.
    `;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.include("something");
  });

  it("INSERT database something", () => {
    const abap = `INSERT databasetabl FROM TABLE something.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.include("something");
  });

  it("SELECT, for all entries", () => {
    const abap = `
TYPES: BEGIN OF ty_type,
         field TYPE c LENGTH 1,
       END OF ty_type.
DATA: lt_fae TYPE STANDARD TABLE OF ty_type.
SELECT column FROM table INTO TABLE @DATA(lt_results)
  FOR ALL ENTRIES IN @lt_fae
  WHERE column = @lt_fae-field.

DELETE TABLE lt_results FROM 10.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0, issues[0]?.getMessage());
  });

  it("APPEND INITIAL LINE ASSSIGNING something", () => {
    const abap = `
    DATA tab TYPE STANDARD TABLE OF string.
    APPEND INITIAL LINE TO tab ASSIGNING <something>.
    `;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.include("<something>");
  });

  it("LOOP AT FROM something", () => {
    const abap = `
  DATA tab TYPE STANDARD TABLE OF string.
  LOOP AT tab INTO DATA(row) FROM something.
    WRITE row.
  ENDLOOP.
    `;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.include("something");
  });

  it("resolve dashed name, source", () => {
    const abap = `
    DATA dummy-name TYPE c LENGTH 1.
    WRITE dummy-name.
    `;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("dashed name, target", () => {
    const abap = `
    DATA: hok-code TYPE string.
    hok-code = 'DISP'.
    `;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("dashed component names, structure with header line", () => {
    const abap = `
DATA: BEGIN OF g OCCURS 10,
        mvke-matnr TYPE c LENGTH 18,
        mara-meins-0109 TYPE c LENGTH 3,
      END OF g.
CLEAR g-mvke-matnr.
g-mara-meins-0109 = 'KG'.
WRITE g-mvke-matnr.
WRITE g-mara-meins-0109.
APPEND g.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("dashed component names, %G00", () => {
    const abap = `
DATA: BEGIN OF %g00 OCCURS 10,
        mvke-matnr TYPE c LENGTH 18,
        mara-meins-0109 TYPE c LENGTH 3,
      END OF %g00.
CLEAR %g00-mvke-matnr.
%g00-mara-meins-0109 = 'KG'.
IF %g00-mvke-matnr = %g00-mara-meins-0109.
ENDIF.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("dashed component names, nested structure, longest match first", () => {
    const abap = `
TYPES: BEGIN OF ty_inner,
         matnr TYPE c LENGTH 18,
       END OF ty_inner.
DATA: BEGIN OF s,
        mvke TYPE ty_inner,
        mvke-matnr TYPE REF TO i,
      END OF s.
DATA ref TYPE REF TO i.
ref = s-mvke-matnr.
s-mvke-matnr = ref.
CLEAR s-mvke-matnr.
WRITE s-mvke-matnr->*.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("dashed component names, LIKE", () => {
    const abap = `
DATA: BEGIN OF t01 OCCURS 100,
        bkpf-belnr(10) TYPE c,
      END OF t01.
DATA: BEGIN OF t01err OCCURS 10,
        bkpf-belnr LIKE t01-bkpf-belnr,
      END OF t01err.
DATA single LIKE t01-bkpf-belnr.
t01err-bkpf-belnr = t01-bkpf-belnr.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("dashed component names, LIKE, nested structure, longest match first", () => {
    const abap = `
TYPES: BEGIN OF ty_inner,
         matnr TYPE c LENGTH 18,
       END OF ty_inner.
DATA: BEGIN OF s,
        mvke TYPE ty_inner,
        mvke-matnr TYPE REF TO i,
      END OF s.
DATA ref LIKE s-mvke-matnr.
DATA inner LIKE s-mvke.
ref = s-mvke-matnr.
WRITE ref->*.
inner-matnr = 'A'.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("dashed component names, not found", () => {
    const abap = `
DATA: BEGIN OF s,
        mvke-matnr TYPE c LENGTH 18,
      END OF s.
WRITE s-mvke-meins.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.include("not found");
  });

  it("dashed variable name, SELECT INTO and WHERE", () => {
    const abap = `
DATA wa-tanum TYPE c LENGTH 10.
SELECT SINGLE tanum FROM ltap INTO (wa-tanum) WHERE tanum = wa-tanum.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("dashed field symbol names via macro, called twice", () => {
    const abap = `
DEFINE _fs.
  FIELD-SYMBOLS <data-&1> TYPE any.
END-OF-DEFINITION.
_fs foo.
_fs bar.
DATA int TYPE i.
ASSIGN int TO <data-foo>.
<data-foo> = 2.
WRITE <data-foo>.
IF <data-bar> IS ASSIGNED.
ENDIF.
UNASSIGN <data-foo>.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("dashed field symbol name, not found", () => {
    const abap = `
FIELD-SYMBOLS <data-foo> TYPE any.
WRITE <data-bar>.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.include("<data-bar");
  });

  it("ADD FROM TO GIVING", () => {
    const abap = `
DATA: BEGIN OF s, wkg001 TYPE p, wkg002 TYPE p, wkg003 TYPE p, END OF s.
DATA r TYPE p.
DATA p_from TYPE i VALUE 1.
DATA p_to TYPE i VALUE 3.
ADD s-wkg001 FROM 1 TO 3 GIVING r.
ADD s-wkg001 FROM p_from
  TO p_to
  GIVING r.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("get runtime inline", () => {
    const abap = `
  GET RUN TIME FIELD DATA(stop).
  WRITE stop.
    `;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("built-in match function", () => {
    const abap = `DATA(result) = match( val = || regex = || ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equals(undefined);
  });

  it("FIND, MATCH OFFSET inline", () => {
    const abap = `
    FIND |sdf| IN |sdfsd| IGNORING CASE MATCH OFFSET DATA(offset).
    WRITE offset.
    `;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("CALL TRANSFORMATION with inline", () => {
    const abap = `
    CALL TRANSFORMATION id SOURCE data = 2 RESULT XML DATA(content).
    CLEAR content.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("FOR IN voided", () => {
    const abap = `
    TYPES ty_integers TYPE STANDARD TABLE OF i WITH EMPTY KEY.
    DATA(lt_integers) = cl_void=>method( ).
    DATA(copy) = VALUE ty_integers( FOR lv_int IN lt_integers ( lv_int ) ).
    `;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("WRITE syst-sysid.", () => {
    const abap = `WRITE syst-sysid.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("STATICS BEGIN INCLUDE", () => {
    const abap = `
  STATICS BEGIN OF bar.
  INCLUDE STRUCTURE syst.
  STATICS END OF bar.

  WRITE bar-sysid.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("FAE, table_line", () => {
    const abap = `
    TYPES ty_char40 TYPE c LENGTH 40.
    DATA lt_sha1 TYPE STANDARD TABLE OF ty_char40 WITH EMPTY KEY.
    SELECT * FROM ags_objects
      INTO TABLE @DATA(rt_list)
      FOR ALL ENTRIES IN @lt_sha1
      WHERE sha1 = @lt_sha1-table_line.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0, issues[0]?.getMessage());
  });

  it("CONTROLS w_tabstrip TYPE TABSTRIP", () => {
    const abap = `
    CONTROLS w_tabstrip TYPE TABSTRIP.
    w_tabstrip-activetab = 'FOO'.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("UPDATE database table with field reference", () => {
    const prog = `UPDATE ztab SET value1 = value1 + 1 WHERE field1 = 'abc'.`;
    const issues = runMulti([
      {filename: "ztab.tabl.xml", contents: ztab},
      {filename: "zfoobar.prog.abap", contents: prog},
    ]);
    expect(issues.length).to.equals(0);
  });

  it("GET PF status inline", () => {
    const prog = `
    DATA gui_status_prog TYPE sy-repid.
    GET PF-STATUS DATA(gui_status) PROGRAM gui_status_prog.
    ASSERT gui_status IS NOT INITIAL.`;
    const issues = runMulti([
      {filename: "zfoobar.prog.abap", contents: prog},
    ]);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("SELECT as, INLINED", () => {
    const prog = `
SELECT field1, value1 AS foobar
    FROM ztab
    INTO TABLE @DATA(lt_tab).
loop at lt_tab into data(sdf).
  write / sdf-field1.
  write / sdf-foobar.
endloop.`;
    const issues = runMulti([
      {filename: "ztab.tabl.xml", contents: ztab},
      {filename: "zfoobar.prog.abap", contents: prog},
    ]);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("SELECT integer literal with alias", () => {
    const prog = `
TYPES: BEGIN OF ty_result,
         field1 TYPE c LENGTH 20,
         value1 TYPE x LENGTH 4,
         d      TYPE i,
       END OF ty_result.
DATA lt_result TYPE STANDARD TABLE OF ty_result WITH EMPTY KEY.
SELECT field1, value1, 111 AS d
  FROM ztab
  INTO CORRESPONDING FIELDS OF TABLE @lt_result
  WHERE field1 IS NOT NULL.`;
    const issues = runMulti([
      {filename: "ztab.tabl.xml", contents: ztab},
      {filename: "zfoobar.prog.abap", contents: prog},
    ]);
    expect(issues.length).to.equal(0, issues[0]?.getMessage());
  });

  it("concat_lines_of", () => {
    const abap = `
    DATA tab TYPE STANDARD TABLE OF string.
    WRITE concat_lines_of( table = tab sep = | | ).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("LET inside VALUE", () => {
    const abap = `
TYPES: BEGIN OF ty_distance,
  distance TYPE i,
END OF ty_distance.
DATA(parameters) = VALUE ty_distance( LET distance = 10 IN distance = distance ).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("CONCATENATE LINES to inline", () => {
    const abap = `
    DATA lt_text TYPE STANDARD TABLE OF string.
    CONCATENATE LINES OF lt_text INTO DATA(lv_querystring) SEPARATED BY space.
    WRITE lv_querystring.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("line_exists(", () => {
    const abap = `
    DATA t_data TYPE STANDARD TABLE OF i.
    IF line_exists( t_data[ table_line = 2 ] ).
    ENDIF.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("escaped function and method names, !line_exists(, #2529", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS m RETURNING VALUE(r) TYPE i.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD m.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  DATA(table) = VALUE string_table( ( |test| ) ).
  IF !line_exists( table[ table_line = |test| ] ).
  ENDIF.
  DATA(upper) = !to_upper( |test| ).
  DATA(lines) = !lines( table ).
  DATA(int) = lcl=>!m( ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("escaped function name, not found, #2529", () => {
    const abap = `
DATA(sdf) = !no_such_function( 2 ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.contain("not found");
  });

  it("condense() with del parameter", () => {
    const abap = `WRITE condense( val = |dsf| del = |\r| ).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("CONTROLS TABLEVIEW", () => {
    const abap = `
    CONTROLS ctrl TYPE TABLEVIEW USING SCREEN '0002'.
    WRITE ctrl-current_line.
    `;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("TABBED BLOCK", () => {
    const abap = `
    SELECTION-SCREEN BEGIN OF TABBED BLOCK tabb FOR 20 LINES.
    SELECTION-SCREEN END OF BLOCK tabb.

    tabb-dynnr = 110.
    `;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("APPEND INITIAL LINE with inline, void", () => {
    const abap = `
    DATA tab TYPE voided.
    APPEND INITIAL LINE TO tab ASSIGNING FIELD-SYMBOL(<ls_tab1>).
    WRITE <ls_tab1>.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("FORM, TABLES with LIKE table typing", () => {
    const abap = `
TYPES: BEGIN OF ty_type,
         field TYPE string,
       END OF ty_type.

DATA tab TYPE STANDARD TABLE OF ty_type.

FORM foo TABLES bar LIKE tab.
  WRITE bar-field.
ENDFORM.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("LIKE typing with header lines", () => {
    const abap = `
TYPES: BEGIN OF ty_type,
         field TYPE c LENGTH 1,
       END OF ty_type.

DATA tab1 TYPE ty_type OCCURS 0 WITH HEADER LINE.

DATA tab2 LIKE tab1 OCCURS 0 WITH HEADER LINE.

LOOP AT tab2.
  WRITE tab2-field.
ENDLOOP.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("text elements, with text redefined", () => {
    const abap = `
  DATA text TYPE c LENGTH 1.
  WRITE TEXT-abc.
  WRITE text.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("LOOP AT simple select option", () => {
    const abap = `
  DATA var TYPE i.
  SELECT-OPTIONS foo FOR var.

  LOOP AT foo.
    WRITE foo-low.
  ENDLOOP.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("SELECT-OPTIONS for structure component", () => {
    const abap = `
TYPES: BEGIN OF ty_bar,
         line TYPE c LENGTH 10,
       END OF ty_bar.
DATA ty_where TYPE ty_bar.

SELECT-OPTIONS s_where FOR ty_where NO-DISPLAY.

START-OF-SELECTION.
  WRITE s_where-low-line.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("SELECT-OPTIONS passed as a range of a structure", () => {
    const abap = `
TYPES: BEGIN OF ty_bar,
         line TYPE c LENGTH 10,
       END OF ty_bar.
DATA ty_where TYPE ty_bar.

CLASS lcl_par DEFINITION.
  PUBLIC SECTION.
    CLASS-DATA lr_where LIKE RANGE OF ty_where.
ENDCLASS.

CLASS lcl_sel DEFINITION.
  PUBLIC SECTION.
    METHODS select
      CHANGING
        VALUE(xr_where) LIKE lcl_par=>lr_where.
ENDCLASS.

CLASS lcl_sel IMPLEMENTATION.
  METHOD select.
  ENDMETHOD.
ENDCLASS.

SELECT-OPTIONS s_where FOR ty_where NO-DISPLAY.

START-OF-SELECTION.
  DATA lo_sel TYPE REF TO lcl_sel.
  CREATE OBJECT lo_sel.
  lo_sel->select( CHANGING xr_where = s_where[] ).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("RAP for global authorization", () => {
    const abap = `
CLASS lhc_ZASIS_I_RULESET DEFINITION.
  PRIVATE SECTION."
    METHODS get_global_authorizations  FOR GLOBAL AUTHORIZATION
      IMPORTING REQUEST requested_authorizations FOR ruleset RESULT result.
ENDCLASS.

CLASS lhc_ZASIS_I_RULESET IMPLEMENTATION.
  METHOD get_global_authorizations.
    IF requested_authorizations-%create = 2.
      INSERT VALUE #( ) INTO reported-ruleset.
    ENDIF.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("RAP for instance authorization, failed and reported", () => {
    const abap = `
CLASS lhc_process DEFINITION.
  PRIVATE SECTION.
    METHODS get_instance_authorizations FOR INSTANCE AUTHORIZATION
      IMPORTING keys REQUEST requested_authorizations FOR Process RESULT result.
    METHODS get_authorizations FOR AUTHORIZATION
      IMPORTING keys REQUEST requested_authorizations FOR Process RESULT result.
ENDCLASS.

CLASS lhc_process IMPLEMENTATION.
  METHOD get_instance_authorizations.
    INSERT VALUE #( ) INTO TABLE failed-process.
    INSERT VALUE #( ) INTO TABLE reported-process.
  ENDMETHOD.
  METHOD get_authorizations.
    INSERT VALUE #( ) INTO TABLE failed-process.
    INSERT VALUE #( ) INTO TABLE reported-process.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("LOOP AT select option", () => {
    const abap = `
TYPES: BEGIN OF ty_type,
         fieldname TYPE c LENGTH 10,
       END OF ty_type.

DATA bar TYPE STANDARD TABLE OF ty_type WITH HEADER LINE.

SELECT-OPTIONS foo FOR bar NO INTERVALS LOWER CASE.

LOOP AT foo.
  WRITE foo-low.
ENDLOOP.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("FORM with LIKE table body", () => {
    const abap = `
    DATA int TYPE i.
    RANGES foo FOR int.
    FORM name USING input LIKE foo[].
      LOOP AT input INTO DATA(d).
      ENDLOOP.
    ENDFORM.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("contains() with regex", () => {
    const abap = `
    IF contains( val = 'a' regex = 'a' ).
    ENDIF.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("macro call with dashes", () => {
    const abap = `
TYPES: BEGIN OF ty_type,
         field TYPE c,
       END OF ty_type.
DATA var TYPE ty_type.
DEFINE _foo.
  WRITE &1.
END-OF-DEFINITION.
_foo var-field.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("LIKE TABLE OF object reference", () => {
    const abap = `
CLASS lcl_bar DEFINITION.
  PUBLIC SECTION.
    DATA foo TYPE i.
ENDCLASS.
CLASS lcl_bar IMPLEMENTATION.
ENDCLASS.
DATA man    TYPE REF TO lcl_bar.
DATA it_lev LIKE TABLE OF man->foo.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("ENUM STRUCTURE", () => {
    const abap = `
TYPES:
  BEGIN OF ENUM te_content_type STRUCTURE content_type,
    right,
    target,
    left,
  END OF ENUM te_content_type STRUCTURE content_type.

DATA foo TYPE te_content_type.
foo = content_type-right.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("CREATE OBJECT TYPE, not found", () => {
    const abap = `
DATA ref TYPE REF TO object.
CREATE OBJECT ref TYPE zcl_not_found.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
  });

  it("CREATE OBJECT TYPE, generic instantiation error", () => {
    const abap = `
DATA ref TYPE REF TO object.
CREATE OBJECT ref.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
  });

  it("NEW lcl_clas( )->settings", () => {
    const abap = `
CLASS lcl_clas DEFINITION.
  PUBLIC SECTION.
    DATA:
      BEGIN OF settings READ-ONLY,
        field TYPE abap_bool,
      END OF settings.
ENDCLASS.
CLASS lcl_clas IMPLEMENTATION.
ENDCLASS.

DATA(bar) = NEW lcl_clas( )->settings.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("NEW lcl_clas( )->settings-field", () => {
    const abap = `
CLASS lcl_clas DEFINITION.
  PUBLIC SECTION.
    DATA:
      BEGIN OF settings READ-ONLY,
        field TYPE abap_bool,
      END OF settings.
ENDCLASS.
CLASS lcl_clas IMPLEMENTATION.
ENDCLASS.

DATA(bar) = NEW lcl_clas( )->settings-field.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("ref via ->*", () => {
    const abap = `
  FIELD-SYMBOLS <table_structure> TYPE any.
  DATA dynamic_line TYPE REF TO data.
  CREATE DATA dynamic_line TYPE ('sdfds').
  ASSIGN dynamic_line->* TO <table_structure>.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("LOOP AT REFERENCE INTO", () => {
    const abap = `
TYPES: BEGIN OF ty_tab,
         text TYPE string,
       END OF ty_tab.
DATA lt_message TYPE STANDARD TABLE OF ty_tab.

LOOP AT lt_message REFERENCE INTO DATA(lr_message).
  WRITE lr_message->text.
ENDLOOP.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("READ TABLE any, expect error", () => {
    const abap = `
  CLASS lcl_bar DEFINITION.
    PUBLIC SECTION.
      METHODS method IMPORTING act TYPE any.
  ENDCLASS.
  CLASS lcl_bar IMPLEMENTATION.
    METHOD method.
      FIELD-SYMBOLS <row1> TYPE any.
      READ TABLE act INDEX 1 ASSIGNING <row1>.
    ENDMETHOD.
  ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
  });

  it("READ INDEX TABLE INDEX, ok", () => {
    const abap = `
CLASS lcl_bar DEFINITION.
  PUBLIC SECTION.
    METHODS method IMPORTING act TYPE any.
ENDCLASS.
CLASS lcl_bar IMPLEMENTATION.
  METHOD method.
    FIELD-SYMBOLS <tab> TYPE INDEX TABLE.
    FIELD-SYMBOLS <row1> TYPE any.
    ASSIGN act TO <tab>.
    READ TABLE <tab> INDEX 1 ASSIGNING <row1>.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("DESCRIBE, variables not defined, expect error", () => {
    const abap = `
    DATA type1 TYPE i.
    DESCRIBE FIELD act TYPE type1.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
  });

  it("DESCRIBE, ok", () => {
    const abap = `
    DATA act TYPE i.
    DATA type1 TYPE c LENGTH 1.
    DESCRIBE FIELD act TYPE type1.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("No infer error for NEW#", () => {
    const abap = `
CLASS foo DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS bar IMPORTING foo TYPE REF TO foo.
ENDCLASS.

CLASS foo IMPLEMENTATION.
  METHOD bar.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  foo=>bar( NEW #( ) ).
  foo=>bar( foo = NEW #( ) ).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("No infer error for NEW #, called via NEW", () => {
    const abap = `
CLASS bar DEFINITION.
ENDCLASS.
CLASS bar IMPLEMENTATION.
ENDCLASS.

CLASS foo DEFINITION.
  PUBLIC SECTION.
    METHODS constructor IMPORTING bar TYPE REF TO bar.
ENDCLASS.

CLASS foo IMPLEMENTATION.
  METHOD constructor.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  NEW foo( bar = NEW #( ) ).
  NEW foo( NEW #( ) ).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("NEW infer, voids", () => {
    const abap = `
    NEW cl_void( parameter = NEW #( ) ).
    NEW cl_void( NEW #( ) ).
    DATA foo TYPE REF TO cl_void.
    foo = NEW #( parameter = NEW #( ) ).
    foo = NEW #( NEW #( ) ).
    `;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("NEW data reference via class type", () => {
    const abap = `
CLASS foo DEFINITION.
  PUBLIC SECTION.
    TYPES: BEGIN OF ty,
             moo TYPE i,
           END OF ty.
ENDCLASS.
CLASS foo IMPLEMENTATION.
ENDCLASS.
START-OF-SELECTION.
  DATA(structure) = NEW foo=>ty( moo = 2 ).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("NEW data reference via interface type", () => {
    const abap = `
INTERFACE yif_foo.
    TYPES: BEGIN OF ty,
             moo TYPE i,
           END OF ty.
ENDINTERFACE.
START-OF-SELECTION.
  DATA(structure) = NEW yif_foo=>ty( moo = 2 ).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("VALUE #, empty string", () => {
    const abap = `
    DATA result TYPE string.
    result = VALUE #( ).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("VALUE #, character literal in string table, error", () => {
    const abap = `
    DATA lt_values TYPE STANDARD TABLE OF string WITH EMPTY KEY.
    lt_values = VALUE #( ( 'material' ) ).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.contain("not compatible with StringType");
  });

  it("VALUE #, empty character literal in string table, error", () => {
    const abap = `
    DATA tab TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
    tab = VALUE #( ( '' ) ).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.contain("not compatible with StringType");
  });

  it("VALUE #, empty character literal in string table method parameter, error", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    TYPES ty TYPE STANDARD TABLE OF string WITH EMPTY KEY.
    METHODS bar IMPORTING moo TYPE ty.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD bar.
    bar( VALUE #( ( '' ) ) ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.contain("not compatible with StringType");
  });

  it("VALUE #, too short character literal in sorted table, error", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    TYPES tchar TYPE c LENGTH 10.
    TYPES ty TYPE SORTED TABLE OF tchar WITH UNIQUE KEY table_line.
    METHODS bar IMPORTING moo TYPE ty.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD bar.
    bar( VALUE #( ( '' ) ) ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.contain("not compatible with row type c LENGTH 10");
  });

  it("VALUE #, too short character literal in standard table, ok, padded", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    TYPES tchar TYPE c LENGTH 10.
    TYPES ty TYPE STANDARD TABLE OF tchar WITH EMPTY KEY.
    METHODS bar IMPORTING moo TYPE ty.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD bar.
    bar( VALUE #( ( '' ) ) ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("VALUE #, compatible character literal in sorted table, ok", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    TYPES tchar TYPE c LENGTH 10.
    TYPES ty TYPE SORTED TABLE OF tchar WITH UNIQUE KEY table_line.
    METHODS bar IMPORTING moo TYPE ty.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD bar.
    bar( VALUE #( ( 'abcdefghij' ) ) ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("VALUE #, character literal in standard table of numc, error", () => {
    const abap = `
TYPES ty TYPE n LENGTH 4.
DATA lt_screens TYPE STANDARD TABLE OF ty WITH DEFAULT KEY.
lt_screens = VALUE #( ( '0100' ) ).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.contain("not compatible with row type n LENGTH 4");
  });

  it("VALUE #, string literal in standard table of c, error", () => {
    const abap = `
TYPES ty TYPE c LENGTH 20.
DATA active_ucomm TYPE STANDARD TABLE OF ty WITH DEFAULT KEY.
active_ucomm = VALUE #( ( \`BACK\` ) ).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.contain("not compatible with row type c LENGTH 20");
  });

  it("VALUE #, converted character literal in standard table of numc, ok", () => {
    const abap = `
TYPES ty TYPE n LENGTH 4.
DATA lt_screens TYPE STANDARD TABLE OF ty WITH DEFAULT KEY.
lt_screens = VALUE #( ( CONV #( '0100' ) ) ).`;
    const issues = runProgram(abap, [], Release.v750);
    expect(issues.length).to.equals(0, issues.map(i => i.getMessage()).join(", "));
  });

  it("VALUE #, too short hex in sorted table, error", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    TYPES tx TYPE x LENGTH 4.
    TYPES ty TYPE SORTED TABLE OF tx WITH UNIQUE KEY table_line.
    METHODS bar IMPORTING moo TYPE ty.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD bar.
    DATA src TYPE x LENGTH 2.
    bar( VALUE #( ( src ) ) ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.contain("not compatible with row type x LENGTH 4");
  });

  it("VALUE, integer literal row for int8 table, error", () => {
    const abap = `
TYPES ty_tab TYPE STANDARD TABLE OF int8 WITH EMPTY KEY.
DATA n TYPE i VALUE 1.
DATA(result) = VALUE ty_tab( ( 0 ) ).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.contain("not compatible with row type");
  });

  it("VALUE, integer variable row for int8 table, error", () => {
    const abap = `
TYPES ty_tab TYPE STANDARD TABLE OF int8 WITH EMPTY KEY.
DATA n TYPE i VALUE 1.
DATA(result) = VALUE ty_tab( ( n ) ).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.contain("not compatible with row type");
  });

  it("VALUE, integer literal row for float table, error", () => {
    const abap = `
TYPES ty_tab TYPE STANDARD TABLE OF f WITH EMPTY KEY.
DATA n TYPE i VALUE 1.
DATA(result) = VALUE ty_tab( ( 0 ) ).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.contain("not compatible with row type");
  });

  it("VALUE, integer literal row for decfloat34 table, error", () => {
    const abap = `
TYPES ty_tab TYPE STANDARD TABLE OF decfloat34 WITH EMPTY KEY.
DATA n TYPE i VALUE 1.
DATA(result) = VALUE ty_tab( ( 1 ) ).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.contain("not compatible with row type");
  });

  it("VALUE, int8 variable row for integer table, error", () => {
    const abap = `
TYPES ty_tab TYPE STANDARD TABLE OF i WITH EMPTY KEY.
DATA n TYPE i VALUE 1.
DATA big TYPE int8.
DATA(result) = VALUE ty_tab( ( big ) ).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.contain("not compatible with row type");
  });

  it("VALUE, numc component row for integer table, error", () => {
    const abap = `
TYPES: BEGIN OF ty_row,
         index TYPE n LENGTH 10,
       END OF ty_row.
DATA lt_rows TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY.
DATA lt_index TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
lt_index = VALUE #( FOR ls_row IN lt_rows ( ls_row-index ) ).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.equal("VALUE, source type n not compatible with row type i");
  });

  it("VALUE, numc variable row for integer table, error", () => {
    const abap = `
TYPES ty_tab TYPE STANDARD TABLE OF i WITH EMPTY KEY.
DATA num TYPE n LENGTH 10.
DATA(result) = VALUE ty_tab( ( num ) ).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.equal("VALUE, source type n not compatible with row type i");
  });

  it("VALUE, CONV of numc component row for integer table, ok", () => {
    const abap = `
TYPES: BEGIN OF ty_row,
         index TYPE n LENGTH 10,
       END OF ty_row.
DATA lt_rows TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY.
DATA lt_index TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
lt_index = VALUE #( FOR ls_row IN lt_rows ( CONV #( ls_row-index ) ) ).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("VALUE, numc variable row for numc table, ok", () => {
    const abap = `
TYPES ty_num TYPE n LENGTH 10.
TYPES ty_tab TYPE STANDARD TABLE OF ty_num WITH EMPTY KEY.
DATA num TYPE n LENGTH 10.
DATA(result) = VALUE ty_tab( ( num ) ).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("VALUE, integer variable row for integer table, ok", () => {
    const abap = `
TYPES ty_tab TYPE STANDARD TABLE OF i WITH EMPTY KEY.
DATA int TYPE i.
DATA(result) = VALUE ty_tab( ( int ) ).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("VALUE, integer assigned to numc component, ok, converted", () => {
    const abap = `
TYPES: BEGIN OF ty_row,
         index TYPE n LENGTH 10,
       END OF ty_row.
DATA lt_rows TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY.
DATA int TYPE i.
lt_rows = VALUE #( ( index = int ) ).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("VALUE, integer literal row for integer table, ok", () => {
    const abap = `
TYPES ty_tab TYPE STANDARD TABLE OF i WITH EMPTY KEY.
DATA n TYPE i VALUE 1.
DATA(result) = VALUE ty_tab( ( 1 ) ( n ) ).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("VALUE, CONV row for int8 table, ok", () => {
    const abap = `
TYPES ty_tab TYPE STANDARD TABLE OF int8 WITH EMPTY KEY.
DATA n TYPE i VALUE 1.
DATA(result) = VALUE ty_tab( ( CONV #( 0 ) ) ).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("VALUE, int8 variable row for int8 table, ok", () => {
    const abap = `
TYPES ty_tab TYPE STANDARD TABLE OF int8 WITH EMPTY KEY.
DATA n TYPE i VALUE 1.
DATA big TYPE int8.
DATA(result) = VALUE ty_tab( ( big ) ).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("VALUE, arithmetic expression row for int8 table, not checked", () => {
    const abap = `
TYPES ty_tab TYPE STANDARD TABLE OF int8 WITH EMPTY KEY.
DATA n TYPE i VALUE 1.
DATA(result) = VALUE ty_tab( ( n + 1 ) ).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("VALUE, integer literal row for packed table, not checked", () => {
    const abap = `
TYPES ty_tab TYPE STANDARD TABLE OF p WITH EMPTY KEY.
DATA n TYPE i VALUE 1.
DATA dummy TYPE i.
DATA(result) = VALUE ty_tab( ( 1 ) ).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("VALUE, integer literal row for string table, not checked", () => {
    const abap = `
TYPES ty_tab TYPE STANDARD TABLE OF string WITH EMPTY KEY.
DATA n TYPE i VALUE 1.
DATA(result) = VALUE ty_tab( ( 1 ) ).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("VALUE #, too short hex in standard table, ok, padded", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    TYPES tx TYPE x LENGTH 4.
    TYPES ty TYPE STANDARD TABLE OF tx WITH EMPTY KEY.
    METHODS bar IMPORTING moo TYPE ty.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD bar.
    DATA src TYPE x LENGTH 2.
    bar( VALUE #( ( src ) ) ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("VALUE #, compatible hex in sorted table, ok", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    TYPES tx TYPE x LENGTH 4.
    TYPES ty TYPE SORTED TABLE OF tx WITH UNIQUE KEY table_line.
    METHODS bar IMPORTING moo TYPE ty.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD bar.
    DATA src TYPE x LENGTH 4.
    bar( VALUE #( ( src ) ) ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("VALUE #, string literal in string table, ok", () => {
    const abap = `
    DATA lt_values TYPE STANDARD TABLE OF string WITH EMPTY KEY.
    lt_values = VALUE #( ( \`material\` ) ).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("void method, value with row", () => {
    const abap = `cl_void=>method( VALUE #( ( row = 2 ) ) ).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("NEW in structured data", () => {
    const abap = `
  CLASS lcl_bar DEFINITION.
  ENDCLASS.
  CLASS lcl_bar IMPLEMENTATION.
  ENDCLASS.

  FORM moo.
    TYPES: BEGIN OF ty_dict,
             rollname TYPE string,
             obj      TYPE REF TO lcl_bar,
           END OF ty_dict.

    DATA(ls_blah) = VALUE ty_dict(
        rollname = 'bar'
        obj      = NEW #( ) ).
  ENDFORM.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equals(undefined);
  });

  it("raise exception type not found", () => {
    const abap = `RAISE EXCEPTION TYPE zcx_sdfdsfdsfdsdsf.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
  });

  it("raise exception type not found, but voided", () => {
    const abap = `RAISE EXCEPTION TYPE cx_foobar.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("raise exception", () => {
    const abap = `
    DATA lx_error TYPE REF TO cx_foobar.
    RAISE EXCEPTION lx_error.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equals(undefined);
  });

  it("nested TYPES definition", () => {
    const abap = `
TYPES:
  BEGIN OF ty_result,
    ci_has_errors TYPE abap_bool,
    BEGIN OF statistics,
      duration_in_seconds TYPE i,
    END OF statistics,
  END OF ty_result.

DATA result TYPE ty_result.

WRITE result-statistics-duration_in_seconds.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("voided method call, should not give any error", () => {
    const abap = `
    DATA pv_error TYPE string.
    cl_document_bcs=>create_document( i_text = VALUE #( ( line = pv_error ) ) ).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("aliased attribute", () => {
    const abap = `
  INTERFACE lif_ajson.
    DATA mt_json_tree TYPE string.
  ENDINTERFACE.

  CLASS lcl_ajson DEFINITION.
    PUBLIC SECTION.
      INTERFACES lif_ajson.
      ALIASES mt_json_tree FOR lif_ajson~mt_json_tree.
  ENDCLASS.

  CLASS lcl_ajson IMPLEMENTATION.
  ENDCLASS.

  FORM bar.
    DATA ajson TYPE REF TO lcl_ajson.
    WRITE ajson->mt_json_tree.
  ENDFORM.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("aliased method", () => {
    const abap = `
INTERFACE lif_ajson.
  METHODS method.
ENDINTERFACE.

CLASS lcl_ajson DEFINITION.
  PUBLIC SECTION.
    INTERFACES lif_ajson.
    ALIASES method FOR lif_ajson~method.
ENDCLASS.

CLASS lcl_ajson IMPLEMENTATION.
  METHOD lif_ajson~method.
  ENDMETHOD.
ENDCLASS.

FORM bar.
  DATA ajson TYPE REF TO lcl_ajson.
  ajson->method( ).
ENDFORM.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("test something", () => {
    const abap = `
INTERFACE lif_html.
  METHODS render.
ENDINTERFACE.

CLASS lcl_viewer DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS to_html RETURNING VALUE(ref) TYPE REF TO lif_html.
ENDCLASS.

CLASS lcl_viewer IMPLEMENTATION.
  METHOD to_html.
  ENDMETHOD.
ENDCLASS.

FORM bar.
  lcl_viewer=>to_html( )->render( ).
ENDFORM.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("interface implementing voided interface", () => {
    const abap = `INTERFACE zif_foobar PUBLIC.
      INTERFACES if_voided.
    ENDINTERFACE.`;
    const issues = runInterface(abap);
    expect(issues.length).to.equals(0);
  });

  it("interface implementing non-existing interface, expect error", () => {
    const abap = `INTERFACE zif_foobar PUBLIC.
      INTERFACES zif_error.
    ENDINTERFACE.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
  });

  it("dynamic call, no syntax error expected", () => {
    const abap = `
  DATA lv_lock TYPE string.
  CALL METHOD (lv_lock)=>enqueue.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("refer table type WITH HEADER LINE", () => {
    const abap = `
TYPES: BEGIN OF ty_foo,
         field TYPE string,
       END OF ty_foo.
TYPES ttyp TYPE STANDARD TABLE OF ty_foo.
DATA moo TYPE ttyp WITH HEADER LINE.

LOOP AT moo.
  WRITE moo-field.
ENDLOOP.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("invalid type with WITH HEADER LINE", () => {
    const abap = `DATA moo TYPE i WITH HEADER LINE.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
  });

  it("MESSAGE WITH TEXT, on 702", () => {
    const abap = `MESSAGE e001(00) WITH TEXT-001.`;
    const issues = runProgram(abap, [], Release.v702);
    expect(issues.length).to.equals(0);
  });

  it("LOOP at list with header line", () => {
    const abap = `
  DATA list(250) OCCURS 0 WITH HEADER LINE.
  LOOP AT list.
    WRITE / list.
  ENDLOOP.`;
    const issues = runProgram(abap, [], Release.v702);
    expect(issues[0]?.getMessage()).to.equals(undefined);
  });

  it("TYPES with OCCURS", () => {
    const abap = `
    TYPES tab TYPE i OCCURS 150.
    DATA fieldtab TYPE tab WITH HEADER LINE.`;
    const issues = runProgram(abap, [], Release.v702);
    expect(issues.length).to.equals(0);
  });

  it("RAISE EXCEPTION must be a object reference", () => {
    const abap = `RAISE EXCEPTION 'A'.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
  });

  it("RAISE EXCEPTION, ok, voided", () => {
    const abap = `
    DATA lx_root TYPE REF TO cx_root.
    RAISE EXCEPTION lx_root.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("RAISE EXCEPTION, error, generic", () => {
    const abap = `
FORM bar USING foo TYPE any.
  RAISE EXCEPTION foo.
ENDFORM.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
  });

  it("setting data from interfaced interface", () => {
    const abap = `
INTERFACE if_node.
  DATA type TYPE i.
ENDINTERFACE.

INTERFACE if_open.
  INTERFACES if_node.
ENDINTERFACE.

CLASS lcl_open_node DEFINITION.
  PUBLIC SECTION.
    INTERFACES if_open.
    METHODS constructor.
ENDCLASS.

CLASS lcl_open_node IMPLEMENTATION.
  METHOD constructor.
    if_node~type = 2.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("dereference and assignment of data ref", () => {
    const abap = `
  DATA tab TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
  DATA row LIKE LINE OF tab.
  DATA ref TYPE REF TO i.
  APPEND INITIAL LINE TO tab REFERENCE INTO ref.
  ref->* = 2.
  LOOP AT tab INTO row.
    WRITE row.
  ENDLOOP.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("CALL METHOD voided", () => {
    const abap = `CALL METHOD cl_sdfdsf=>method.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("voided with header line", () => {
    const abap = `DATA fieldtab TYPE voidedvoid WITH HEADER LINE.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("FIND with stuff after SUBMATCHES", () => {
    const abap = `
  DATA sdummy TYPE string.
  DATA lv_ticks TYPE string.
  DATA lv_offset TYPE string.
  FIND FIRST OCCURRENCE OF REGEX 'sdf' IN sdummy SUBMATCHES lv_ticks lv_offset IGNORING CASE.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("FIND with stuff after SUBMATCHES, 2", () => {
    const abap = `
  DATA lv_line TYPE string.
  DATA lv_color TYPE string.
  FIND REGEX 'SDFDSFS' IN lv_line
            SUBMATCHES DATA(lv_count) lv_color
            MATCH OFFSET DATA(lv_offset)
            MATCH LENGTH DATA(lv_length).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("SELECT, FOR ALL ENTRIES with @me->", () => {
    const abap = `
CLASS ycl_test_linter DEFINITION.
  PUBLIC SECTION.
    TYPES:
      BEGIN OF output_dict,
             trkorr TYPE c LENGTH 4,
           END OF output_dict.
    DATA list TYPE STANDARD TABLE OF output_dict WITH EMPTY KEY.
    METHODS select.
ENDCLASS.

CLASS ycl_test_linter IMPLEMENTATION.
  METHOD select.
    SELECT field1, field2
      FROM voided
      FOR ALL ENTRIES IN @me->list
      WHERE ztest_lint_e070~trkorr = @me->list-trkorr
      INTO TABLE @DATA(master).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0, issues[0]?.getMessage());
  });

  it("MODIFY, expect database table not found", () => {
    const abap = `
  FIELD-SYMBOLS <bar> TYPE any.
  MODIFY ztab FROM @<bar>.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.contain("ztab");
  });

  it("DELETE, expect database table not found", () => {
    const abap = `
  DELETE FROM ztab WHERE value1 = 'abc'.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.contain("ztab");
  });

  it("DELETE, database field exists", () => {
    const abap = `
DATA lv_value TYPE i.
DELETE FROM ztab WHERE value1 = @lv_value.`;
    const issues = runMulti([
      {filename: "ztab.tabl.xml", contents: ztab},
      {filename: "zfoobar.prog.abap", contents: abap},
    ]);
    expect(issues.length).to.equals(0);
  });

  it("DELETE, database field does not exist", () => {
    const abap = `
DATA lv_run_id TYPE i.
DELETE FROM ztab WHERE allocation_run_id = @lv_run_id.`;
    const issues = runMulti([
      {filename: "ztab.tabl.xml", contents: ztab},
      {filename: "zfoobar.prog.abap", contents: abap},
    ]);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.equal("checkFields, field ALLOCATION_RUN_ID not found");
  });

  it("INSERT, expect database table not found", () => {
    const abap = `
  FIELD-SYMBOLS <bar> TYPE any.
  INSERT INTO ztab VALUES <bar>.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.contain("ztab");
  });

  it("UPDATE, expect database table not found", () => {
    const abap = `
  UPDATE ztab SET value1 = 'abc' WHERE field1 = 'sdfs'.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.contain("ztab");
  });

  it("UPDATE, expect database table not found", () => {
    const abap = `
  DATA lt_sort TYPE TABLE OF dd03l.
  SELECT tabname
  INTO TABLE @DATA(lt_dd02l)
  FROM dd02l
  FOR ALL ENTRIES IN @lt_sort
  WHERE tabname = @lt_sort-tabname.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("CONVERT DATE inline", () => {
    const abap = `
DATA date TYPE d.
DATA time TYPE t.
DATA tz TYPE timezone.
CONVERT DATE date TIME time INTO TIME STAMP DATA(timestamp) TIME ZONE tz.
WRITE / timestamp.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it.skip("error cannot define length and decimals for date", () => {
    const abap = `
TYPES ty TYPE d LENGTH 5 DECIMALS 2.`;
    const issues = runProgram(abap);
    expect(issues[0].getMessage()).to.include("not possible");
  });

  it("multiple inline field symbols, okay", () => {
    const abap = `
  TYPES ty_tab TYPE STANDARD TABLE OF i WITH EMPTY KEY.
  DATA turtles TYPE ty_tab.
  DATA(new1) = VALUE ty_tab( FOR <x> IN turtles ( <x> ) ).
  DATA(new2) = VALUE ty_tab( FOR <x> IN turtles ( <x> ) ).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("superclass with same private variable name", () => {
    const abap = `
CLASS lcl_bar DEFINITION.
  PRIVATE SECTION.
    DATA bar TYPE i.
ENDCLASS.
CLASS lcl_bar IMPLEMENTATION.
ENDCLASS.

CLASS lcl_foo DEFINITION INHERITING FROM lcl_bar.
  PRIVATE SECTION.
    DATA bar TYPE i.
ENDCLASS.
CLASS lcl_foo IMPLEMENTATION.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("multiple identical named DATA definitions", () => {
    const abap = `
DATA date TYPE d.
DATA date TYPE d.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
  });

  it("multiple identical named TYPE definitions", () => {
    const abap = `
  TYPES ty TYPE i.
  TYPES ty TYPE i.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
  });

  it("interface multiple identical named TYPE definitions", () => {
    const abap = `
    interface bar.
  TYPES: BEGIN OF bodyorgs_update_webhook_config,
           url TYPE string,
         END OF bodyorgs_update_webhook_config.
  TYPES: BEGIN OF bodyorgs_update_webhook_config,
           url TYPE string,
         END OF bodyorgs_update_webhook_config.
         endinterface.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
  });

  it("function group with local FORM", () => {
    const topabap = `FUNCTION-POOL ZFUGR1.`;
    const topxml = `<?xml version="1.0" encoding="utf-8"?>
    <abapGit version="v1.0.0">
     <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
      <asx:values>
       <PROGDIR>
        <NAME>LZFUGR1TOP</NAME>
        <DBAPL>S</DBAPL>
        <DBNA>D$</DBNA>
        <SUBC>I</SUBC>
        <APPL>S</APPL>
        <FIXPT>X</FIXPT>
        <LDBNAME>D$S</LDBNAME>
        <UCCHECK>X</UCCHECK>
       </PROGDIR>
      </asx:values>
     </asx:abap>
    </abapGit>`;
    const saplabap = `INCLUDE LZFUGR1TOP.
    INCLUDE LZFUGR1UXX.`;
    const saplxml = `<?xml version="1.0" encoding="utf-8"?>
    <abapGit version="v1.0.0">
     <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
      <asx:values>
       <PROGDIR>
        <NAME>SAPLZFUGR1</NAME>
        <DBAPL>S</DBAPL>
        <DBNA>D$</DBNA>
        <SUBC>F</SUBC>
        <APPL>S</APPL>
        <RLOAD>E</RLOAD>
        <FIXPT>X</FIXPT>
        <LDBNAME>D$S</LDBNAME>
        <UCCHECK>X</UCCHECK>
       </PROGDIR>
      </asx:values>
     </asx:abap>
    </abapGit>`;
    const fugrxml = `<?xml version="1.0" encoding="utf-8"?>
    <abapGit version="v1.0.0" serializer="LCL_OBJECT_FUGR" serializer_version="v1.0.0">
     <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
      <asx:values>
       <AREAT>test</AREAT>
       <INCLUDES>
        <SOBJ_NAME>LZFUGR1TOP</SOBJ_NAME>
        <SOBJ_NAME>SAPLZFUGR1</SOBJ_NAME>
       </INCLUDES>
       <FUNCTIONS>
        <item>
         <FUNCNAME>ZFUGR1_FM</FUNCNAME>
         <SHORT_TEXT>test</SHORT_TEXT>
        </item>
       </FUNCTIONS>
      </asx:values>
     </asx:abap>
    </abapGit>`;
    const functionabap = `FUNCTION zfugr1_fm.
      PERFORM local_form.
    ENDFUNCTION.
    FORM local_form.
    ENDFORM.`;
    const issues = runMulti([
      {filename: "zfugr1.fugr.lzfugr1top.abap", contents: topabap},
      {filename: "zfugr1.fugr.lzfugr1top.xml", contents: topxml},
      {filename: "zfugr1.fugr.saplzfugr1.abap", contents: saplabap},
      {filename: "zfugr1.fugr.saplzfugr1.xml", contents: saplxml},
      {filename: "zfugr1.fugr.xml", contents: fugrxml},
      {filename: "zfugr1.fugr.zfugr1_fm.abap", contents: functionabap}]);
    expect(issues.length).to.equals(0);
  });

  it("FUGR include INCLUDEd in PROG", () => {
    const topabap = `FUNCTION-POOL ZFUGR1.`;
    const topxml = `<?xml version="1.0" encoding="utf-8"?>
    <abapGit version="v1.0.0">
     <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
      <asx:values>
       <PROGDIR>
        <NAME>LZFUGR1TOP</NAME>
        <DBAPL>S</DBAPL>
        <DBNA>D$</DBNA>
        <SUBC>I</SUBC>
        <APPL>S</APPL>
        <FIXPT>X</FIXPT>
        <LDBNAME>D$S</LDBNAME>
        <UCCHECK>X</UCCHECK>
       </PROGDIR>
      </asx:values>
     </asx:abap>
    </abapGit>`;
    const saplabap = `  INCLUDE lzfugr1top.
  INCLUDE lzfugr1uxx.
INCLUDE lzfugr1f01.`;
    const saplxml = `<?xml version="1.0" encoding="utf-8"?>
    <abapGit version="v1.0.0">
     <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
      <asx:values>
       <PROGDIR>
        <NAME>SAPLZFUGR1</NAME>
        <DBAPL>S</DBAPL>
        <DBNA>D$</DBNA>
        <SUBC>F</SUBC>
        <APPL>S</APPL>
        <RLOAD>E</RLOAD>
        <FIXPT>X</FIXPT>
        <LDBNAME>D$S</LDBNAME>
        <UCCHECK>X</UCCHECK>
       </PROGDIR>
      </asx:values>
     </asx:abap>
    </abapGit>`;
    const fugrxml = `<?xml version="1.0" encoding="utf-8"?>
    <abapGit version="v1.0.0" serializer="LCL_OBJECT_FUGR" serializer_version="v1.0.0">
     <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
      <asx:values>
       <AREAT>test</AREAT>
       <INCLUDES>
        <SOBJ_NAME>LZFUGR1F01</SOBJ_NAME>
        <SOBJ_NAME>LZFUGR1TOP</SOBJ_NAME>
        <SOBJ_NAME>SAPLZFUGR1</SOBJ_NAME>
       </INCLUDES>
      </asx:values>
     </asx:abap>
    </abapGit>`;
    const f01abap = `FORM moo. ENDFORM.`;
    const f01xml = `<?xml version="1.0" encoding="utf-8"?>
    <abapGit version="v1.0.0">
     <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
      <asx:values>
       <PROGDIR>
        <NAME>LZFUGR1F01</NAME>
        <SUBC>I</SUBC>
        <APPL>S</APPL>
        <RLOAD>E</RLOAD>
        <UCCHECK>X</UCCHECK>
       </PROGDIR>
       <TPOOL>
        <item>
         <ID>R</ID>
         <ENTRY>Include LZFUGR1F01</ENTRY>
         <LENGTH>18</LENGTH>
        </item>
       </TPOOL>
      </asx:values>
     </asx:abap>
    </abapGit>`;
    const progabap = `REPORT zprog.
PERFORM moo.
INCLUDE lzfugr1f01.`;
    const issues = runMulti([
      {filename: "zfugr1.fugr.lzfugr1top.abap", contents: topabap},
      {filename: "zfugr1.fugr.lzfugr1top.xml", contents: topxml},
      {filename: "zfugr1.fugr.saplzfugr1.abap", contents: saplabap},
      {filename: "zfugr1.fugr.saplzfugr1.xml", contents: saplxml},
      {filename: "zfugr1.fugr.xml", contents: fugrxml},
      {filename: "zfugr1.fugr.lzfugr1f01.abap", contents: f01abap},
      {filename: "zfugr1.fugr.lzfugr1f01.xml", contents: f01xml},
      {filename: "zprog.prog.abap", contents: progabap}]);
    expect(issues.length).to.equals(0);
  });

  it("FORM name with dashes not found", () => {
    const abap = `PERFORM foo-bar.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.contain("foo-bar");
  });

  it("voided table expression", () => {
    const abap = `
  DATA ref_scan_manager TYPE REF TO sdfsdfsd.
  DATA(back_structure) = ref_scan_manager->structures[ 2 ].
  DATA(sdfs) = ref_scan_manager->statements[ back_structure-stmnt_from ].
  WRITE sdfs.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("FORM name with dashes found", () => {
    const abap = `
    FORM foo-bar.
    ENDFORM.
    PERFORM foo-bar.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("NEW class not found", () => {
    const abap = `NEW zcl_bar( ).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
  });

  it("NEW class not found, method call", () => {
    const abap = `NEW zcl_bar( )->method( ).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.contain("zcl_bar");
  });

  it("NEW, voided", () => {
    const abap = `NEW cl_bar( ).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("NEW, voided, method call", () => {
    const abap = `NEW cl_bar( )->moo( ).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("INSERT INTO TABLE ASSIGNING inline", () => {
    const abap = `
DATA: BEGIN OF gs_data,
        name TYPE string,
      END OF gs_data.
DATA mt_data LIKE STANDARD TABLE OF gs_data WITH EMPTY KEY.
INSERT VALUE #( name = 'XYZ' ) INTO TABLE mt_data ASSIGNING FIELD-SYMBOL(<ls_data>).
WRITE <ls_data>-name.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("CLAS, INCLUDEs", () => {
    const clas = `CLASS zcl_inc DEFINITION PUBLIC FINAL CREATE PUBLIC.
  PUBLIC SECTION.
    METHODS sdfds.
ENDCLASS.
CLASS ZCL_INC IMPLEMENTATION.
  METHOD sdfds.
    INCLUDE zincclas.
    moo = 2.
  ENDMETHOD.
ENDCLASS.`;
    const zincclas = `DATA moo TYPE i.`;
    const issues = runMulti([
      {filename: "zcl_inc.clas.abap", contents: clas},
      {filename: "zincclas.prog.abap", contents: zincclas},
      {filename: "zincclas.prog.xml", contents: "<SUBC>I</SUBC>"}]);
    expect(issues.length).to.equals(0);
  });

  it("function group with TABLES STRUCTURE parameter, voided type", () => {
    const topabap = `FUNCTION-POOL ZFUGR_TEST.`;
    const topxml = `<?xml version="1.0" encoding="utf-8"?>
    <abapGit version="v1.0.0">
     <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
      <asx:values>
       <PROGDIR>
        <NAME>LZFUGR_TESTTOP</NAME>
        <DBAPL>S</DBAPL>
        <DBNA>D$</DBNA>
        <SUBC>I</SUBC>
        <APPL>S</APPL>
        <FIXPT>X</FIXPT>
        <LDBNAME>D$S</LDBNAME>
        <UCCHECK>X</UCCHECK>
       </PROGDIR>
      </asx:values>
     </asx:abap>
    </abapGit>`;
    const saplabap = `INCLUDE LZFUGR_TESTTOP.
    INCLUDE LZFUGR_TESTUXX.`;
    const saplxml = `<?xml version="1.0" encoding="utf-8"?>
    <abapGit version="v1.0.0">
     <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
      <asx:values>
       <PROGDIR>
        <NAME>SAPLZFUGR_TEST</NAME>
        <DBAPL>S</DBAPL>
        <DBNA>D$</DBNA>
        <SUBC>F</SUBC>
        <APPL>S</APPL>
        <RLOAD>E</RLOAD>
        <FIXPT>X</FIXPT>
        <LDBNAME>D$S</LDBNAME>
        <UCCHECK>X</UCCHECK>
       </PROGDIR>
      </asx:values>
     </asx:abap>
    </abapGit>`;
    const fugrxml = `<?xml version="1.0" encoding="utf-8"?>
    <abapGit version="v1.0.0" serializer="LCL_OBJECT_FUGR" serializer_version="v1.0.0">
     <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
      <asx:values>
       <AREAT>test</AREAT>
       <INCLUDES>
        <SOBJ_NAME>LZFUGR_TESTTOP</SOBJ_NAME>
        <SOBJ_NAME>SAPLZFUGR_TEST</SOBJ_NAME>
       </INCLUDES>
       <FUNCTIONS>
        <item>
         <FUNCNAME>ZTABLSTRU</FUNCNAME>
         <SHORT_TEXT>test</SHORT_TEXT>
         <TABLES>
          <RSTBL>
           <PARAMETER>FOOBAR</PARAMETER>
           <DBSTRUCT>EDIDC</DBSTRUCT>
          </RSTBL>
         </TABLES>
        </item>
       </FUNCTIONS>
      </asx:values>
     </asx:abap>
    </abapGit>`;
    const functionabap = `FUNCTION ztablstru.
*"----------------------------------------------------------------------
*"*"Local Interface:
*"  TABLES
*"      FOOBAR STRUCTURE  EDIDC
*"----------------------------------------------------------------------

  WRITE foobar-docnum.

ENDFUNCTION.`;
    const issues = runMulti([
      {filename: "zfugr_test.fugr.lzfugr_testtop.abap", contents: topabap},
      {filename: "zfugr_test.fugr.lzfugr_testtop.xml", contents: topxml},
      {filename: "zfugr_test.fugr.saplzfugr_test.abap", contents: saplabap},
      {filename: "zfugr_test.fugr.saplzfugr_test.xml", contents: saplxml},
      {filename: "zfugr_test.fugr.xml", contents: fugrxml},
      {filename: "zfugr_test.fugr.ztablstru.abap", contents: functionabap}]);
    expect(issues.length).to.equals(0);
  });

  it("SELECT without INTO, implicit workarea not found", () => {
    const abap = `
    SELECT * FROM foobar WHERE field = 'bar'.
    ENDSELECT.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
  });

  it("SELECT without INTO, aggregation", () => {
    const abap = `SELECT COUNT(*) FROM tcdrp WHERE object = 2.
    SELECT COUNT( * ) FROM tcdrp WHERE object = 2.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("SELECT without INTO, aggregation 2", () => {
    const abap = `DATA lv_primary type string.
    data lv_where type string.
    SELECT COUNT(*) FROM (lv_primary) WHERE (lv_where).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("create voided object", () => {
    const abap = `
    DATA lo_zip TYPE REF TO cl_abap_zip.
    CREATE OBJECT lo_zip.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("create object, dynamic", () => {
    const abap = `
  DATA lo_manifest_provider TYPE REF TO object.
  DATA lv_dyn TYPE string.
  CREATE OBJECT lo_manifest_provider TYPE (lv_dyn).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("instantiate abstract, 1", () => {
    const abap = `
  CLASS vehicle DEFINITION ABSTRACT.
  ENDCLASS.
  CLASS vehicle IMPLEMENTATION.
  ENDCLASS.
  DATA my_car TYPE REF TO vehicle.
  CREATE OBJECT my_car TYPE vehicle.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
  });

  it("instantiate abstract, 2", () => {
    const abap = `
  CLASS vehicle DEFINITION ABSTRACT.
  ENDCLASS.
  CLASS vehicle IMPLEMENTATION.
  ENDCLASS.
  DATA my_car TYPE REF TO vehicle.
  CREATE OBJECT my_car.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
  });

  it("instantiate abstract, 3", () => {
    const abap = `
  CLASS vehicle DEFINITION ABSTRACT.
  ENDCLASS.
  CLASS vehicle IMPLEMENTATION.
  ENDCLASS.
  DATA my_car TYPE REF TO vehicle.
  my_car = NEW #( ).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
  });

  it("instantiate abstract, 4", () => {
    const abap = `
  CLASS vehicle DEFINITION ABSTRACT.
  ENDCLASS.
  CLASS vehicle IMPLEMENTATION.
  ENDCLASS.
  DATA my_car TYPE REF TO vehicle.
  my_car = NEW vehicle( ).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
  });

  it("instantiate abstract, 5, global", () => {
    const cls = `
  CLASS cl_vehicle DEFINITION ABSTRACT.
  ENDCLASS.
  CLASS cl_vehicle IMPLEMENTATION.
  ENDCLASS.`;

    const abap = `START-OF-SELECTION.
  DATA: BEGIN OF foo,
          bar TYPE REF TO cl_vehicle,
        END OF foo.
  CREATE OBJECT foo-bar.`;
    const issues = runMulti([
      {contents: cls, filename: "cl_vehicle.clas.abap"},
      {contents: abap, filename: "zprogram.prog.abap"}]);
    expect(issues.length).to.equals(1);
  });

  it("ADD", () => {
    const abap = `
  DATA int TYPE i.
  ADD 2 TO int.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("CLOSE DATASET", () => {
    const abap = `DATA bar TYPE string.
    CLOSE DATASET bar.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("ELSEIF", () => {
    const abap = `IF 1 = 2.
    ELSEIF 3 = 4.
    ENDIF.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("dynamic INSERT, full errornamespace", () => {
    const abap = `FIELD-SYMBOLS <ls_table> TYPE any.
    DATA c_tabname TYPE string.
    INSERT (c_tabname) FROM <ls_table>.`;
    const issues = runProgram(abap, [], Release.v702, ".");
    expect(issues.length).to.equals(0);
  });

  it("dynamic INSERT, FROM TABLE casting", () => {
    const abap = `DATA table_name TYPE string.
    DATA casting_table TYPE REF TO data.
    INSERT (table_name) FROM TABLE @casting_table->*.`;
    const issues = runProgram(abap, [], Release["open-abap"]);
    expect(issues.length).to.equals(0);
  });

  it("dynamic SELECT COUNT, INTO inline DATA", () => {
    const abap = `DATA table_name TYPE string.
    SELECT COUNT( * ) FROM (table_name) INTO @DATA(num_of_ana_rows).
    WRITE / num_of_ana_rows.`;
    const issues = runProgram(abap, [], Release["open-abap"]);
    expect(issues.length).to.equals(0);
  });

  it("dynamic DELETE, full errornamespace", () => {
    const abap = `DATA c_tabname TYPE string.
    DELETE FROM (c_tabname) WHERE type = 2.`;
    const issues = runProgram(abap, [], Release.v702, ".");
    expect(issues.length).to.equals(0);
  });

  it("dynamic MODIFY, full errornamespace, ls_content not found", () => {
    const abap = `DATA c_tabname TYPE string.
    FIELD-SYMBOLS <ls_table> TYPE any.
    MODIFY (c_tabname) FROM ls_content.`;
    const issues = runProgram(abap, [], Release.v702, ".");
    expect(issues.length).to.equals(1);
  });

  it("INCLUDE AS 1", () => {
    const abap = `
TYPES: BEGIN OF bar,
         field TYPE c LENGTH 1,
       END OF bar.
TYPES: BEGIN OF something,
         field1 TYPE c LENGTH 1.
         INCLUDE TYPE bar AS mo.
TYPES END OF something.
DATA moo TYPE something.
WRITE moo-field1.
WRITE moo-mo-field.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equals(undefined);
  });

  it("INCLUDE AS 2", () => {
    const abap = `
TYPES: BEGIN OF bar,
         field TYPE c LENGTH 1,
       END OF bar.
TYPES: BEGIN OF something,
         field1 TYPE c LENGTH 1.
         INCLUDE TYPE bar AS mo.
TYPES END OF something.
DATA moo TYPE something.
WRITE moo-field.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equals(undefined);
  });

  it("structure, duplicate field names", () => {
    const abap = `
TYPES: BEGIN OF main,
           foo TYPE i,
           foo TYPE i,
         END OF main.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
  });

  it("PROG includes from FUGR", () => {
    const d01abap = `DATA bar TYPE i.`;
    const d01xml = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <PROGDIR>
    <NAME>LZFUGR1D01</NAME>
    <SUBC>I</SUBC>
    <APPL>S</APPL>
    <RLOAD>E</RLOAD>
    <UCCHECK>X</UCCHECK>
   </PROGDIR>
   <TPOOL>
    <item>
     <ID>R</ID>
     <ENTRY>Include LZFUGR1D01</ENTRY>
     <LENGTH>18</LENGTH>
    </item>
   </TPOOL>
  </asx:values>
 </asx:abap>
</abapGit>`;
    const topabap = `FUNCTION-POOL zfugr1.`;
    const topxml = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <PROGDIR>
    <NAME>LZFUGR1TOP</NAME>
    <DBAPL>S</DBAPL>
    <DBNA>D$</DBNA>
    <SUBC>I</SUBC>
    <APPL>S</APPL>
    <FIXPT>X</FIXPT>
    <LDBNAME>D$S</LDBNAME>
    <UCCHECK>X</UCCHECK>
   </PROGDIR>
  </asx:values>
 </asx:abap>
</abapGit>`;
    const saplabap = `
    INCLUDE LZFUGR1TOP.
    INCLUDE LZFUGR1UXX.
    INCLUDE LZFUGR1D01.`;
    const saplxml = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <PROGDIR>
    <NAME>SAPLZFUGR1</NAME>
    <DBAPL>S</DBAPL>
    <DBNA>D$</DBNA>
    <SUBC>F</SUBC>
    <APPL>S</APPL>
    <RLOAD>E</RLOAD>
    <FIXPT>X</FIXPT>
    <LDBNAME>D$S</LDBNAME>
    <UCCHECK>X</UCCHECK>
   </PROGDIR>
  </asx:values>
 </asx:abap>
</abapGit>`;
    const fugrxml = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_FUGR" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <AREAT>test</AREAT>
   <INCLUDES>
    <SOBJ_NAME>LZFUGR1D01</SOBJ_NAME>
    <SOBJ_NAME>LZFUGR1TOP</SOBJ_NAME>
    <SOBJ_NAME>SAPLZFUGR1</SOBJ_NAME>
   </INCLUDES>
  </asx:values>
 </asx:abap>
</abapGit>`;
    const progabap = `INCLUDE lzfugr1d01.
    WRITE bar.`;
    const issues = runMulti([
      {filename: "zfugr1.fugr.lzfugr1d01.abap", contents: d01abap},
      {filename: "zfugr1.fugr.lzfugr1d01.xml", contents: d01xml},
      {filename: "zfugr1.fugr.lzfugr1top.abap", contents: topabap},
      {filename: "zfugr1.fugr.lzfugr1top.xml", contents: topxml},
      {filename: "zfugr1.fugr.saplzfugr1.abap", contents: saplabap},
      {filename: "zfugr1.fugr.saplzfugr1.xml", contents: saplxml},
      {filename: "zfugr1.fugr.xml", contents: fugrxml},
      {filename: "zfugr1.prog.abap", contents: progabap}]);
    expect(issues[0]?.getMessage()).to.equals(undefined);
  });

  it("private types from superclass should not be inherited", () => {
    const abap = `
CLASS top DEFINITION.
  PRIVATE SECTION.
    TYPES ty TYPE c LENGTH 1.
ENDCLASS.
CLASS top IMPLEMENTATION.
ENDCLASS.

CLASS sub DEFINITION INHERITING FROM top.
  PRIVATE SECTION.
    TYPES ty TYPE c LENGTH 1.
ENDCLASS.
CLASS sub IMPLEMENTATION.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equals(undefined);
  });

  it("testclass referencing friended type", () => {
    const test = `
    CLASS ltcl_syntax_cases DEFINITION DEFERRED.
    CLASS zcl_sdfsdf DEFINITION LOCAL FRIENDS ltcl_syntax_cases.

    CLASS ltcl_syntax_cases DEFINITION FINAL FOR TESTING RISK LEVEL HARMLESS DURATION SHORT.
      PRIVATE SECTION.
        DATA: mt_after_parse TYPE zcl_sdfsdf=>ty_match_tt.
    ENDCLASS.
    CLASS ltcl_syntax_cases IMPLEMENTATION.
    ENDCLASS.`;
    const clas = `
    CLASS zcl_sdfsdf DEFINITION PUBLIC.
      PROTECTED SECTION.
        TYPES:
          BEGIN OF ty_match,
            text_tag TYPE string,
          END OF ty_match .
        TYPES:
          ty_match_tt TYPE STANDARD TABLE OF ty_match WITH DEFAULT KEY.
    ENDCLASS.
    CLASS zcl_sdfsdf IMPLEMENTATION.
    ENDCLASS.`;
    const issues = runMulti([
      {filename: "zcl_sdfsdf.clas.abap", contents: clas},
      {filename: "zcl_sdfsdf.clas.testclasses.abap", contents: test}]);
    expect(issues.length).to.equals(0);
  });

  it("testclass referencing friended type, create object", () => {
    const test = `
    CLASS ltcl_syntax_cases DEFINITION DEFERRED.
    CLASS zcl_sdfsdf DEFINITION LOCAL FRIENDS ltcl_syntax_cases.

    CLASS ltcl_syntax_cases DEFINITION FINAL FOR TESTING RISK LEVEL HARMLESS DURATION SHORT.
      PUBLIC SECTION.
        METHODS BAR.
    ENDCLASS.
    CLASS ltcl_syntax_cases IMPLEMENTATION.
      METHOD bar.
        DATA ref TYPE REF TO zcl_sdfsdf.
        CREATE OBJECT ref.
      endmethod.
    ENDCLASS.`;
    const clas = `
    CLASS zcl_sdfsdf DEFINITION PUBLIC CREATE PRIVATE.
    ENDCLASS.
    CLASS zcl_sdfsdf IMPLEMENTATION.
    ENDCLASS.`;
    const issues = runMulti([
      {filename: "zcl_sdfsdf.clas.abap", contents: clas},
      {filename: "zcl_sdfsdf.clas.testclasses.abap", contents: test}]);
    expect(issues[0]?.getMessage()).to.equals(undefined);
  });

  it("CONCATENATE, use before decl", () => {
    const abap = `CONCATENATE lv_str 'foobar' INTO DATA(lv_str) SEPARATED BY space.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("DESCRIBE FIELD HELP-ID, inline", () => {
    const abap = `
DATA lv_x TYPE c LENGTH 10.
DESCRIBE FIELD lv_x HELP-ID DATA(lv_help).
WRITE lv_help.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("DESCRIBE FIELD DECIMALS, target not found", () => {
    const abap = `
DATA lv_x TYPE c LENGTH 10.
DESCRIBE FIELD lv_x DECIMALS lv_notfound.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.contain("lv_notfound");
  });

  it("DESCRIBE FIELD, inline", () => {
    const abap = `
  FIELD-SYMBOLS <bar> TYPE any.
  DESCRIBE FIELD <bar> LENGTH DATA(len) IN CHARACTER MODE.
  WRITE len.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("FORMAT COLOR COL_NEGATIVE INVERSE INTENSIFIED.", () => {
    const abap = `FORMAT COLOR COL_NEGATIVE INVERSE INTENSIFIED.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("FORM, VALUE() STRUCTURE", () => {
    const abap = `DATA: BEGIN OF gs_data,
        field TYPE i,
      END OF gs_data.

FORM name USING VALUE(input) STRUCTURE gs_data.
  WRITE input-field.
ENDFORM.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equals(undefined);
  });

  it("Refer to CONSTANTS from TYPE POOL", () => {
    const pool = `
    TYPE-POOL zfoo.
    CONSTANTS zfoo_moo TYPE c LENGTH 6 VALUE 'foobar'.`;
    const prog = `WRITE zfoo_moo.`;
    const issues = runMulti([
      {filename: "zfoo.type.abap", contents: pool},
      {filename: "zreport.prog.abap", contents: prog}]);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("REDUCE with INDEX INTO", () => {
    const abap = `
    TYPES ty_t_coefficients TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
    DATA it_coefficients TYPE ty_t_coefficients.
    DATA mv_number TYPE c LENGTH 10.
    DATA(rv_val) = REDUCE i( INIT n = 0
                           FOR coef IN it_coefficients
                           INDEX INTO lv_idx
                           LET lv_pos = lv_idx - 1
                           IN NEXT n = n + coef * mv_number+lv_pos(1) ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equals(undefined);
  });

  it("SELECT, multiple inline data definitions", () => {
    const abap = `
SELECT SINGLE field1, field2
  FROM voided
  INTO ( @DATA(lv_field1), @DATA(lv_field2) ).
WRITE lv_field1.
WRITE lv_field2.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equals(undefined);
  });

  it("Less strict handling of constant values", () => {
    const abap = `CONSTANTS bar TYPE if_sxml_node=>node_type VALUE if_sxml_node=>co_nt_final.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equals(undefined);
  });

  it("Less strict handling of constant values, error, not voided", () => {
    const abap = `CONSTANTS bar TYPE c VALUE zerror=>co.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
  });

  it("Less strict handling of constant values, error if undefined is used for length", () => {
    const abap = `
    CONSTANTS bar TYPE if_sxml_node=>node_type VALUE if_sxml_node=>co_nt_final.
    CONSTANTS moo TYPE c LENGTH bar VALUE 'A'.`;
    const issues = runProgram(abap);
    // todo, this should be an error?
    expect(issues[0]?.getMessage()).to.equals(undefined);
  });

  it("FORM type, refer LIKE LINE", () => {
    const abap = `
DATA: BEGIN OF gi_order OCCURS 0,
        date TYPE d,
      END OF gi_order.

FORM block_log USING order LIKE LINE OF gi_order.
  WRITE order-date.
ENDFORM.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equals(undefined);
  });

  it("contains() is voided, not builtin", () => {
    const abap = `
    DATA lv_str TYPE string.
    cl_abap_matcher=>contains( pattern = 'abc' text = lv_str ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equals(undefined);
  });

  it("call strlen()", () => {
    const abap = `
    DATA(len) = strlen( |abc| ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equals(undefined);
  });

  it("call strlen(), 2", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS m1.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD m1.
    DATA(len) = strlen( |abc| ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equals(undefined);
  });

  it("call strlen(), input must be charlike", () => {
    const abap = `
DATA int TYPE i.
WRITE / strlen( int ).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
  });

  it("FORM, TABLES", () => {
    const abap = `
TYPES: BEGIN OF ty,
         id TYPE i,
       END OF ty.
TYPES typ TYPE STANDARD TABLE OF ty WITH EMPTY KEY.

FORM ok TABLES bar TYPE typ.
  WRITE bar[ 1 ]-id.
ENDFORM.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equals(undefined);
  });

  it("Double interface implementation, ok", () => {
    const abap = `
INTERFACE top.
  DATA bar TYPE c LENGTH 1.
ENDINTERFACE.

INTERFACE sub.
  INTERFACES top.
ENDINTERFACE.

CLASS bar DEFINITION.
  PUBLIC SECTION.
    INTERFACES top.
    INTERFACES sub.
ENDCLASS.
CLASS bar IMPLEMENTATION.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equals(undefined);
  });

  it("Double interface implementation, ok, 2", () => {
    const abap = `
INTERFACE if_singleton.
  DATA bar TYPE c LENGTH 1.
ENDINTERFACE.

INTERFACE if_new.
  INTERFACES if_singleton.
ENDINTERFACE.

CLASS cl_base DEFINITION ABSTRACT.
  PUBLIC SECTION.
    INTERFACES if_singleton.
ENDCLASS.
CLASS cl_base IMPLEMENTATION.
ENDCLASS.

CLASS cl_new DEFINITION INHERITING FROM cl_base.
  PUBLIC SECTION.
    INTERFACES if_new.
ENDCLASS.
CLASS cl_new IMPLEMENTATION.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equals(undefined);
  });

  it("Double interface implementation, ok, 3", () => {
    const abap = `
INTERFACE if_singleton.
  DATA bar TYPE c LENGTH 1.
ENDINTERFACE.

INTERFACE if_level.
  INTERFACES if_singleton.
ENDINTERFACE.

INTERFACE if_new.
  INTERFACES if_level.
ENDINTERFACE.

CLASS cl_base DEFINITION ABSTRACT.
  PUBLIC SECTION.
    INTERFACES if_level.
ENDCLASS.
CLASS cl_base IMPLEMENTATION.
ENDCLASS.

CLASS cl_new DEFINITION INHERITING FROM cl_base.
  PUBLIC SECTION.
    INTERFACES if_new.
ENDCLASS.
CLASS cl_new IMPLEMENTATION.
ENDCLASS.
    `;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equals(undefined);
  });

  it("Double interface implementation, ok, 4", () => {
    const abap = `
INTERFACE if_singleton.
  DATA bar TYPE i.
ENDINTERFACE.

INTERFACE if_controller.
  INTERFACES if_singleton.
ENDINTERFACE.

INTERFACE if_new.
  INTERFACES if_singleton.
  INTERFACES if_controller.
ENDINTERFACE.

CLASS cl_new DEFINITION.
  PUBLIC SECTION.
    INTERFACES if_new.
ENDCLASS.
CLASS cl_new IMPLEMENTATION.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equals(undefined);
  });

  it("FIND FIRST inline RESULTS", () => {
    const abap = `
  DATA lv_last TYPE string.
  FIND FIRST OCCURRENCE OF 'sdf' IN lv_last RESULTS DATA(ls_len).
  WRITE ls_len-offset.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equals(undefined);
  });

  it("Cannot move char into tab", () => {
    const abap = `
  DATA tab TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
  tab = '2'.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.contain("Incompatible");
  });

  it("CONV to generic", () => {
    const abap = `
DATA foo TYPE i.
DATA(sdf) = CONV clike( foo ).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.contain("generic");
  });

  it("VALUE of generic table type, no key", () => {
    const abap = `
TYPES: BEGIN OF ty_name_value,
         name  TYPE string,
         value TYPE string,
       END OF ty_name_value.
TYPES ty_table TYPE TABLE OF ty_name_value.
DATA(sdf) = VALUE ty_table(
  ( name = 'key' value = 'a b!' )
  ( name = 'mode' value = 'x' ) ).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.contain("generic");
  });

  it("VALUE of table types with keys, and VALUE # of DATA without key, ok", () => {
    const abap = `
TYPES: BEGIN OF ty_name_value,
         name  TYPE string,
         value TYPE string,
       END OF ty_name_value.
TYPES ty_default TYPE TABLE OF ty_name_value WITH DEFAULT KEY.
TYPES ty_empty TYPE STANDARD TABLE OF ty_name_value WITH EMPTY KEY.
TYPES ty_user TYPE STANDARD TABLE OF ty_name_value WITH NON-UNIQUE KEY name.
DATA(default) = VALUE ty_default( ( name = 'key' value = 'a' ) ).
DATA(empty) = VALUE ty_empty( ( name = 'key' value = 'a' ) ).
DATA(user) = VALUE ty_user( ( name = 'key' value = 'a' ) ).
DATA tab TYPE TABLE OF ty_name_value.
tab = VALUE #( ( name = 'key' value = 'a' ) ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, deferred friend exists", () => {
    const abap = `
CLASS ltcl_xml DEFINITION DEFERRED.

CLASS ltcl_xml_concrete DEFINITION FOR TESTING FRIENDS ltcl_xml.
ENDCLASS.
CLASS ltcl_xml_concrete IMPLEMENTATION.
ENDCLASS.

CLASS ltcl_xml DEFINITION.
ENDCLASS.
CLASS ltcl_xml IMPLEMENTATION.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, deferred friend exists, inherit", () => {
    const abap = `
CLASS ltcl_xml DEFINITION DEFERRED.

CLASS ltcl_base DEFINITION.
ENDCLASS.
CLASS ltcl_base IMPLEMENTATION.
ENDCLASS.

CLASS ltcl_xml_concrete DEFINITION FOR TESTING INHERITING FROM ltcl_base FRIENDS ltcl_xml.
ENDCLASS.
CLASS ltcl_xml_concrete IMPLEMENTATION.
ENDCLASS.

CLASS ltcl_xml DEFINITION.
ENDCLASS.
CLASS ltcl_xml IMPLEMENTATION.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("testclass referencing friended type with super", () => {
    const test = `
CLASS ltcl_xml DEFINITION DEFERRED.

CLASS ltcl_xml_concrete DEFINITION FOR TESTING INHERITING FROM zcl_sdfsdf FRIENDS ltcl_xml.
ENDCLASS.
CLASS ltcl_xml_concrete IMPLEMENTATION.
ENDCLASS.

CLASS ltcl_xml DEFINITION.
ENDCLASS.
CLASS ltcl_xml IMPLEMENTATION.
ENDCLASS.`;
    const clas = `
    CLASS zcl_sdfsdf DEFINITION PUBLIC.
    ENDCLASS.
    CLASS zcl_sdfsdf IMPLEMENTATION.
    ENDCLASS.`;
    const issues = runMulti([
      {filename: "zcl_sdfsdf.clas.abap", contents: clas},
      {filename: "zcl_sdfsdf.clas.testclasses.abap", contents: test}]);
    expect(issues.length).to.equals(0);
  });

  it("ok, deferred friend in error namespace", () => {
    const test = `
CLASS zcl_friend DEFINITION DEFERRED.

CLASS zcl_concrete DEFINITION FOR TESTING INHERITING FROM zcl_super FRIENDS zcl_friend.
ENDCLASS.
CLASS zcl_concrete IMPLEMENTATION.
ENDCLASS.

CLASS zcl_friend DEFINITION.
ENDCLASS.
CLASS zcl_friend IMPLEMENTATION.
ENDCLASS.`;
    const clas = `
    CLASS zcl_super DEFINITION PUBLIC.
    ENDCLASS.
    CLASS zcl_super IMPLEMENTATION.
    ENDCLASS.`;
    const issues = runMulti([
      {filename: "zcl_super.clas.abap", contents: clas},
      {filename: "zcl_super.clas.testclasses.abap", contents: test}]);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("error if friend class does not exist", () => {
    const abap = `
CLASS lcl DEFINITION FRIENDS ycsdf.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.contain("YCSDF does not exist");
  });

  it("Cannot move char into ref", () => {
    const abap = `
    DATA ref TYPE REF TO object.
    ref = '2'.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.contain("Incompatible");
  });

  it("types not compatilbe, DEFAULT vs EMPTY KEY", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    TYPES: BEGIN OF ty1,
             foo TYPE c LENGTH 4,
           END OF ty1.
    TYPES tt1 TYPE STANDARD TABLE OF ty1 WITH DEFAULT KEY.
    TYPES tt2 TYPE STANDARD TABLE OF ty1 WITH EMPTY KEY.

    METHODS foo IMPORTING bar TYPE tt2.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD foo.
    DATA tab TYPE tt1.
    foo( tab ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.contain("not compatible");
  });

  it("Ok move, header line", () => {
    const abap = `
  DATA tab TYPE STANDARD TABLE OF i WITH HEADER LINE.
  tab = 2.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("super and friends instantiation", () => {
    const abap = `
CLASS lcl_super_factory DEFINITION.
  PUBLIC SECTION.
ENDCLASS.

CLASS lcl_super_factory IMPLEMENTATION.

ENDCLASS.

CLASS lcl_class DEFINITION
  CREATE PRIVATE
  FRIENDS lcl_super_factory.

  PUBLIC SECTION.
  PROTECTED SECTION.
  PRIVATE SECTION.

ENDCLASS.

CLASS lcl_class IMPLEMENTATION.


ENDCLASS.

CLASS lcl_sub_factory DEFINITION
  INHERITING FROM lcl_super_factory
  CREATE PUBLIC.

  PUBLIC SECTION.
    METHODS get_instance
      RETURNING
        VALUE(result) TYPE REF TO lcl_class.
  PROTECTED SECTION.
  PRIVATE SECTION.

ENDCLASS.

CLASS lcl_sub_factory IMPLEMENTATION.

  METHOD get_instance.
    CREATE OBJECT result TYPE lcl_class.
  ENDMETHOD.

ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("interface friend can instantiate class with protected creation", () => {
    const abap = `
INTERFACE lif_factory.
ENDINTERFACE.

CLASS lcl_product DEFINITION
  CREATE PROTECTED
  FRIENDS lif_factory.
ENDCLASS.

CLASS lcl_factory DEFINITION.
  PUBLIC SECTION.
    INTERFACES lif_factory.

    CLASS-METHODS create
      RETURNING
        VALUE(result) TYPE REF TO lcl_product.
ENDCLASS.

CLASS lcl_product IMPLEMENTATION.
ENDCLASS.

CLASS lcl_factory IMPLEMENTATION.
  METHOD create.
    CREATE OBJECT result.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  lcl_factory=>create( ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("subclass inherits CREATE PROTECTED from superclass, error", () => {
    const abap = `
CLASS lcl_parent DEFINITION CREATE PROTECTED.
ENDCLASS.
CLASS lcl_parent IMPLEMENTATION.
ENDCLASS.

CLASS lcl_child DEFINITION INHERITING FROM lcl_parent.
ENDCLASS.
CLASS lcl_child IMPLEMENTATION.
ENDCLASS.

CLASS lcl_user DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS run.
ENDCLASS.
CLASS lcl_user IMPLEMENTATION.
  METHOD run.
    DATA(lo_child) = NEW lcl_child( ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal("lcl_child cannot be instantiated, class is defined as protected");
  });

  it("subclass inherits CREATE PROTECTED from superclass, instantiated in itself, ok", () => {
    const abap = `
CLASS lcl_parent DEFINITION CREATE PROTECTED.
ENDCLASS.
CLASS lcl_parent IMPLEMENTATION.
ENDCLASS.

CLASS lcl_child DEFINITION INHERITING FROM lcl_parent.
  PUBLIC SECTION.
    CLASS-METHODS run.
ENDCLASS.
CLASS lcl_child IMPLEMENTATION.
  METHOD run.
    DATA(lo_child) = NEW lcl_child( ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("subclass overrides inherited CREATE PROTECTED with CREATE PUBLIC, ok", () => {
    const abap = `
CLASS lcl_parent DEFINITION CREATE PROTECTED.
ENDCLASS.
CLASS lcl_parent IMPLEMENTATION.
ENDCLASS.

CLASS lcl_child DEFINITION INHERITING FROM lcl_parent CREATE PUBLIC.
ENDCLASS.
CLASS lcl_child IMPLEMENTATION.
ENDCLASS.

START-OF-SELECTION.
  DATA(lo_child) = NEW lcl_child( ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("FORM, untyped USING parameter, ok", () => {
    const abap = `
    FORM sdfsd USING p_sdfsd.
      DATA lt TYPE TABLE OF void.
      lt = p_sdfsd.
    ENDFORM.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("FORM, untyped CHANGING parameter, ok", () => {
    const abap = `
    FORM sdfsd CHANGING p_sdfsd.
      DATA lt TYPE TABLE OF void.
      lt = p_sdfsd.
    ENDFORM.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("Move int to structure not possible", () => {
    const abap = `
TYPES:
  BEGIN OF ts_str,
    comp_one TYPE i,
  END OF ts_str.
DATA lv_int1 TYPE i VALUE 1.
DATA lv_str TYPE ts_str.
MOVE lv_int1 TO lv_str.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(1);
  });

  it("Move string to charlike structre, ok", () => {
    const abap = `
  DATA iv_msg TYPE string.
  DATA:
    BEGIN OF ls_msg,
      a1 TYPE c LENGTH 50,
      a2 TYPE c LENGTH 50,
    END OF ls_msg.

  ls_msg = iv_msg.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("Move string to hexlike structure, not ok", () => {
    const abap = `
DATA iv_msg TYPE string.
DATA: BEGIN OF ls_msg,
        a1 TYPE x LENGTH 50,
        a2 TYPE x LENGTH 50,
      END OF ls_msg.
ls_msg = iv_msg.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(1);
  });

  it("string to xstring, and xstring to string, ok", () => {
    const abap = `
  DATA hex TYPE xstring.
  DATA char TYPE string.
  hex = char.
  char = hex.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, integer to voided structure", () => {
    const abap = `
    TYPES:
    BEGIN OF st_sequence,
      field1 TYPE foo,
      field2 TYPE bar,
    END OF st_sequence.
  DATA l_seq TYPE st_sequence.
  l_seq = sy-tabix.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, string to numc", () => {
    const abap = `
  DATA: BEGIN OF bar,
  foo TYPE n LENGTH 5,
END OF bar.
DATA lv_str TYPE string.
bar = lv_str.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, to table body", () => {
    const abap = `
DATA: li_data TYPE TABLE OF string.
DATA: BEGIN OF lines OCCURS 1,
        txt(1000),
      END OF lines.
lines[] = li_data.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, table body to table body", () => {
    const abap = `
DATA: li_data TYPE TABLE OF string.
DATA: BEGIN OF lines OCCURS 1,
        txt(1000),
      END OF lines.
lines[] = li_data[].`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("error, table body to table header", () => {
    const abap = `
DATA: li_data TYPE TABLE OF string.
DATA: BEGIN OF lines OCCURS 1,
        txt(1000),
      END OF lines.
lines = li_data[].`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(1);
  });

  it("ok, data references and fs", () => {
    const abap = `
TYPES: BEGIN OF ty_bar,
         field TYPE i,
       END OF ty_bar.
DATA er_entity TYPE REF TO ty_bar.
DATA ls_entity TYPE ty_bar.
CREATE DATA er_entity TYPE ty_bar.
ASSIGN er_entity->* TO FIELD-SYMBOL(<ls_entity>).
<ls_entity> = ls_entity.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, clear voided table body", () => {
    const abap = `
  DATA msg TYPE voided.
  CLEAR msg[].`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, date to structure", () => {
    const abap = `
DATA: BEGIN OF l_new_date,
        year(4),
        month(2),
        day(2),
      END OF l_new_date.
DATA l_call_date LIKE sy-datum.
l_new_date = l_call_date.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, char to structure with packed", () => {
    const abap = `
DATA: BEGIN OF g_item_tab OCCURS 0,
        ssdf    TYPE c LENGTH 1,
        days(5) TYPE p,
      END OF g_item_tab.
g_item_tab = ' '.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, clike to structure", () => {
    const abap = `
  FIELD-SYMBOLS <fs> TYPE clike.
  DATA: BEGIN OF ls_key,
          foo TYPE c LENGTH 10,
        END OF ls_key.
  ls_key = <fs>.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, enum default in interface method definition", () => {
    const abap = `
INTERFACE lif_enum_test.
  TYPES:
    BEGIN OF ENUM mode,
      value1,
      value2,
    END OF ENUM mode.

  METHODS:
    blah
      IMPORTING mode TYPE mode DEFAULT value1.
ENDINTERFACE.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, loop group by, with inlines", () => {
    const abap = `
TYPES: BEGIN OF ty_line,
         moo         TYPE string,
         author      TYPE string,
         author_name TYPE string,
       END OF ty_line.

DATA t_line TYPE STANDARD TABLE OF ty_line WITH EMPTY KEY.

LOOP AT t_line ASSIGNING FIELD-SYMBOL(<s_line>)
 GROUP BY ( author = <s_line>-author name = <s_line>-author_name )
          ASSIGNING FIELD-SYMBOL(<t_group>).
  WRITE <t_group>-author.
  WRITE <s_line>-moo.
ENDLOOP.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, loop group by, with inlines, 2", () => {
    const abap = `
TYPES: BEGIN OF ty_line,
         author         TYPE string,
         author_name    TYPE string,
       END OF ty_line.

DATA t_line TYPE STANDARD TABLE OF ty_line WITH EMPTY KEY.

LOOP AT t_line ASSIGNING FIELD-SYMBOL(<s_line>)
    GROUP BY ( author = <s_line>-author name = <s_line>-author_name )
    ASSIGNING FIELD-SYMBOL(<t_group>).
  LOOP AT GROUP <t_group> ASSIGNING <s_line> WHERE author = <s_line>-author.
  ENDLOOP.
ENDLOOP.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("infer type, INSERT INTO TABLE, NEW #", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS bar.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD bar.
    DATA tab TYPE STANDARD TABLE OF REF TO lcl WITH EMPTY KEY.
    INSERT NEW #( ) INTO TABLE tab.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("cyclic referenced global interfaces", () => {
    const intf1 = `INTERFACE zintf1 PUBLIC.
  METHODS blah
    IMPORTING
      iv TYPE c DEFAULT zintf2=>co_true.
ENDINTERFACE.`;
    const intf2 = `INTERFACE zintf2 PUBLIC.
  INTERFACES zintf1.
  CONSTANTS co_true TYPE c LENGTH 1 VALUE 'X'.
ENDINTERFACE.`;
    const issues = runMulti([
      {filename: "zintf1.intf.abap", contents: intf1},
      {filename: "zintf2.intf.abap", contents: intf2},
    ]);
    expect(issues[0]?.getMessage()).to.equals(undefined);
  });

  it("cyclic referenced global interfaces, 2", () => {
    const intf1 = `INTERFACE zintf1 PUBLIC.
  CONSTANTS:
    BEGIN OF gc_type,
      tile TYPE string VALUE zintf2=>co_true,
    END OF gc_type.
ENDINTERFACE.`;
    const intf2 = `INTERFACE zintf2 PUBLIC.
  INTERFACES zintf1.
  CONSTANTS co_true TYPE string VALUE 'X'.
ENDINTERFACE.`;
    const issues = runMulti([
      {filename: "zintf1.intf.abap", contents: intf1},
      {filename: "zintf2.intf.abap", contents: intf2},
    ]);
    expect(issues[0]?.getMessage()).to.equals(undefined);
  });

  it("method lif1~foo( ) not relevant for the reference", () => {
    const abap = `
INTERFACE lif1.
  METHODS foo.
ENDINTERFACE.

INTERFACE lif2.
  METHODS bar.
ENDINTERFACE.

CLASS bar DEFINITION.
  PUBLIC SECTION.
    METHODS run.
ENDCLASS.

CLASS bar IMPLEMENTATION.
  METHOD run.
    DATA ref TYPE REF TO lif2.
    ref->bar( ).
    ref->lif1~foo( ). " <- this should be a syntax error
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.include(`Method "lif1~foo" not found`);
  });

  it("check constructor parameters, ok, case and exclamation", () => {
    const abap = `
CLASS bar DEFINITION.
  PUBLIC SECTION.
    METHODS constructor IMPORTING !IV_bar TYPE i.
    METHODS run.
ENDCLASS.

CLASS bar IMPLEMENTATION.
  METHOD constructor.
    RETURN.
  ENDMETHOD.
  METHOD run.
    DATA ref TYPE REF TO bar.
    CREATE OBJECT ref
      EXPORTING
        iv_bar = 2.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("check constructor parameters, parameter not found", () => {
    const abap = `
CLASS bar DEFINITION.
  PUBLIC SECTION.
    METHODS run.
ENDCLASS.

CLASS bar IMPLEMENTATION.
  METHOD run.
    DATA ref TYPE REF TO bar.
    CREATE OBJECT ref
      EXPORTING
        iv_bar = 2.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.include(`IV_BAR`);
  });

  it("check constructor parameters, parameter not found, with TYPE", () => {
    const abap = `
CLASS bar DEFINITION.
  PUBLIC SECTION.
    METHODS run.
ENDCLASS.

CLASS bar IMPLEMENTATION.
  METHOD run.
    DATA ref TYPE REF TO object.
    CREATE OBJECT ref TYPE bar
      EXPORTING
        iv_bar = 2.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.include(`IV_BAR`);
  });

  it("check constructor parameters, wrong parameter name", () => {
    const abap = `
CLASS bar DEFINITION.
  PUBLIC SECTION.
    METHODS constructor IMPORTING moo TYPE i.
    METHODS run.
ENDCLASS.

CLASS bar IMPLEMENTATION.
  METHOD run.
    DATA ref TYPE REF TO object.
    CREATE OBJECT ref TYPE bar
      EXPORTING
        iv_bar = 2.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.include(`IV_BAR`);
  });

  it("check constructor parameters, parameter must be supplied", () => {
    const abap = `
CLASS bar DEFINITION.
  PUBLIC SECTION.
    METHODS constructor IMPORTING moo TYPE i.
    METHODS run.
ENDCLASS.

CLASS bar IMPLEMENTATION.
  METHOD run.
    DATA ref TYPE REF TO object.
    CREATE OBJECT ref TYPE bar.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.include(`MOO`);
  });

  it("check constructor parameters, from super class", () => {
    const abap = `
CLASS sup DEFINITION.
  PUBLIC SECTION.
    METHODS constructor IMPORTING bar TYPE i.
ENDCLASS.
CLASS sup IMPLEMENTATION.
  METHOD constructor.
  ENDMETHOD.
ENDCLASS.

CLASS sub DEFINITION INHERITING FROM sup.
  PUBLIC SECTION.
    METHODS run.
ENDCLASS.
CLASS sub IMPLEMENTATION.
  METHOD run.
    DATA ref TYPE REF TO sub.
    CREATE OBJECT ref
      EXPORTING
        bar = 2.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("check constructor parameters, pick the right constructor", () => {
    const abap = `
CLASS sup DEFINITION.
  PUBLIC SECTION.
    METHODS constructor IMPORTING bar TYPE i.
ENDCLASS.
CLASS sup IMPLEMENTATION.
  METHOD constructor.
  ENDMETHOD.
ENDCLASS.

CLASS sub DEFINITION INHERITING FROM sup.
  PUBLIC SECTION.
    METHODS constructor IMPORTING moo TYPE i.
    METHODS run.
ENDCLASS.
CLASS sub IMPLEMENTATION.
  METHOD constructor.
    super->constructor( bar = moo ).
  ENDMETHOD.
  METHOD run.
    DATA ref TYPE REF TO sup.
    CREATE OBJECT ref TYPE sub
      EXPORTING
        moo = 2.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("text symbol to a STRING parameter, named", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS m IMPORTING v TYPE string.
    CLASS-METHODS c IMPORTING v TYPE c.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD m.
  ENDMETHOD.
  METHOD c.
  ENDMETHOD.
ENDCLASS.
START-OF-SELECTION.
  lcl=>m( v = 'Hello'(001) ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.contain("is a character literal");
  });

  it("text symbol to a STRING parameter, positional", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS m IMPORTING v TYPE string.
    CLASS-METHODS c IMPORTING v TYPE c.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD m.
  ENDMETHOD.
  METHOD c.
  ENDMETHOD.
ENDCLASS.
START-OF-SELECTION.
  lcl=>m( 'Hello'(001) ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.contain("is a character literal");
  });

  it("plain literal to a STRING parameter, ok", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS m IMPORTING v TYPE string.
    CLASS-METHODS c IMPORTING v TYPE c.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD m.
  ENDMETHOD.
  METHOD c.
  ENDMETHOD.
ENDCLASS.
START-OF-SELECTION.
  lcl=>m( v = 'Hello' ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("text symbol to a C parameter, ok", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS m IMPORTING v TYPE string.
    CLASS-METHODS c IMPORTING v TYPE c.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD m.
  ENDMETHOD.
  METHOD c.
  ENDMETHOD.
ENDCLASS.
START-OF-SELECTION.
  lcl=>c( v = 'Hello'(001) ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("text symbol assigned to a STRING variable, ok", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS m IMPORTING v TYPE string.
    CLASS-METHODS c IMPORTING v TYPE c.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD m.
  ENDMETHOD.
  METHOD c.
  ENDMETHOD.
ENDCLASS.
START-OF-SELECTION.
  DATA lv TYPE string.
  lv = 'Hello'(001).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("text symbol inside a string template to a STRING parameter, ok", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS m IMPORTING v TYPE string.
    CLASS-METHODS c IMPORTING v TYPE c.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD m.
  ENDMETHOD.
  METHOD c.
  ENDMETHOD.
ENDCLASS.
START-OF-SELECTION.
  lcl=>m( v = |{ 'Hello'(001) }| ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("text symbol converted with CONV to a STRING parameter, ok", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS m IMPORTING v TYPE string.
    CLASS-METHODS c IMPORTING v TYPE c.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD m.
  ENDMETHOD.
  METHOD c.
  ENDMETHOD.
ENDCLASS.
START-OF-SELECTION.
  lcl=>m( v = CONV string( 'Hello'(001) ) ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("CREATE DATA TYPE HANDLE, unknown variable", () => {
    const abap = `
DATA lr_data TYPE REF TO data.
CREATE DATA lr_data TYPE HANDLE lo_unknown.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.contain("lo_unknown");
  });

  it("CREATE DATA TYPE HANDLE, variable, ok", () => {
    const abap = `
DATA lr_data TYPE REF TO data.
DATA lo_struct TYPE REF TO cl_abap_structdescr.
DATA lt_comp TYPE cl_abap_structdescr=>component_table.
lo_struct = cl_abap_structdescr=>create( lt_comp ).
CREATE DATA lr_data TYPE HANDLE lo_struct.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("CREATE DATA TYPE HANDLE, field symbol, ok", () => {
    const abap = `
DATA lr_data TYPE REF TO data.
DATA lo_struct TYPE REF TO cl_abap_structdescr.
DATA lt_comp TYPE cl_abap_structdescr=>component_table.
FIELD-SYMBOLS <lo_type> TYPE REF TO cl_abap_datadescr.
ASSIGN lo_struct TO <lo_type>.
CREATE DATA lr_data TYPE HANDLE <lo_type>.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("CREATE DATA TYPE HANDLE, structure component, ok", () => {
    const abap = `
DATA lr_data TYPE REF TO data.
DATA lo_struct TYPE REF TO cl_abap_structdescr.
DATA lt_comp TYPE cl_abap_structdescr=>component_table.
DATA: BEGIN OF ls_meta,
        type TYPE REF TO cl_abap_datadescr,
      END OF ls_meta.
CREATE DATA lr_data TYPE HANDLE ls_meta-type.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("CREATE DATA TYPE HANDLE, dereferenced reference, ok", () => {
    const abap = `
DATA lr_data TYPE REF TO data.
DATA lo_struct TYPE REF TO cl_abap_structdescr.
DATA lt_comp TYPE cl_abap_structdescr=>component_table.
DATA lr_type TYPE REF TO data.
FIELD-SYMBOLS <any> TYPE any.
ASSIGN lr_type->* TO <any>.
CREATE DATA lr_data TYPE HANDLE lr_type->*.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("CREATE DATA TYPE dynamic, ok", () => {
    const abap = `
DATA lr_data TYPE REF TO data.
DATA lo_struct TYPE REF TO cl_abap_structdescr.
DATA lt_comp TYPE cl_abap_structdescr=>component_table.
DATA lv_name TYPE string VALUE 'I'.
CREATE DATA lr_data TYPE (lv_name).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("CREATE DATA LIKE LINE OF generic data, not a table, #4332", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS m CHANGING data TYPE data.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD m.
    DATA ref TYPE REF TO data.
    CREATE DATA ref LIKE LINE OF data.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(`"data" is not an internal table`);
  });

  it("CREATE DATA LIKE LINE OF structure, not a table", () => {
    const abap = `
DATA: BEGIN OF struc,
        field TYPE i,
      END OF struc.
DATA ref TYPE REF TO data.
CREATE DATA ref LIKE LINE OF struc.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(`"struc" is not an internal table`);
  });

  it("CREATE DATA LIKE LINE OF, ok", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS m CHANGING data TYPE data.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD m.
    DATA ref TYPE REF TO data.
    DATA tab TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
    FIELD-SYMBOLS <at> TYPE ANY TABLE.
    ASSIGN data TO <at>.
    CREATE DATA ref LIKE LINE OF <at>.
    CREATE DATA ref LIKE LINE OF tab.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("AMDP OPTIONS, implementation and definition, #4333", () => {
    const abap = `
CLASS zcl_x DEFINITION PUBLIC.
  PUBLIC SECTION.
    INTERFACES if_amdp_marker_hdb.
    CLASS-METHODS m IMPORTING VALUE(iv) TYPE i EXPORTING VALUE(ev) TYPE i.
    CLASS-METHODS n AMDP OPTIONS READ-ONLY IMPORTING VALUE(iv) TYPE i EXPORTING VALUE(ev) TYPE i.
ENDCLASS.
CLASS zcl_x IMPLEMENTATION.
  METHOD m BY DATABASE PROCEDURE FOR HDB LANGUAGE SQLSCRIPT
    OPTIONS READ-ONLY SUPPRESS SYNTAX ERRORS.
    ev = :iv;
  ENDMETHOD.
  METHOD n BY DATABASE PROCEDURE FOR HDB LANGUAGE SQLSCRIPT
    OPTIONS SUPPRESS SYNTAX ERRORS.
    ev = :iv;
  ENDMETHOD.
ENDCLASS.`;
    const issues = runMulti([{filename: "zcl_x.clas.abap", contents: abap}]);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("check constructor parameters, dynamic type, required parameter of static type not checked", () => {
    const abap = `
CLASS sup DEFINITION ABSTRACT.
  PUBLIC SECTION.
    METHODS constructor IMPORTING bar TYPE string.
ENDCLASS.
CLASS sup IMPLEMENTATION.
  METHOD constructor.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  DATA ref TYPE REF TO sup.
  CREATE OBJECT ref TYPE ('SUB').`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("check constructor parameters, dynamic type, unknown parameter of static type not checked", () => {
    const abap = `
CLASS sup DEFINITION ABSTRACT.
  PUBLIC SECTION.
    METHODS constructor IMPORTING bar TYPE string.
ENDCLASS.
CLASS sup IMPLEMENTATION.
  METHOD constructor.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  DATA ref TYPE REF TO sup.
  CREATE OBJECT ref TYPE ('SUB') EXPORTING other = 1.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("check constructor parameters, dynamic type, sources still checked", () => {
    const abap = `
CLASS sup DEFINITION ABSTRACT.
  PUBLIC SECTION.
    METHODS constructor IMPORTING bar TYPE string.
ENDCLASS.
CLASS sup IMPLEMENTATION.
  METHOD constructor.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  DATA ref TYPE REF TO sup.
  CREATE OBJECT ref TYPE ('SUB') EXPORTING other = does_not_exist.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.contain("does_not_exist");
  });

  it("method parameter must be supplied", () => {
    const abap = `
CLASS bar DEFINITION.
  PUBLIC SECTION.
    METHODS moo IMPORTING
      val TYPE i
      req TYPE i.
    METHODS run.
ENDCLASS.

CLASS bar IMPLEMENTATION.
  METHOD run.
    moo( val = 2 ).
  ENDMETHOD.
  METHOD moo.
    RETURN.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.include(`REQ`);
  });

  it("method parameter must be supplied, none", () => {
    const abap = `
CLASS bar DEFINITION.
  PUBLIC SECTION.
    METHODS moo IMPORTING req TYPE i.
    METHODS run.
ENDCLASS.

CLASS bar IMPLEMENTATION.
  METHOD run.
    moo( ).
  ENDMETHOD.
  METHOD moo.
    RETURN.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.include(`req`);
  });

  it("method CHANGING parameter must be supplied", () => {
    const abap = `
CLASS bar DEFINITION.
  PUBLIC SECTION.
    METHODS run.
    METHODS call CHANGING bar TYPE i.
ENDCLASS.

CLASS bar IMPLEMENTATION.
  METHOD call.
    RETURN.
  ENDMETHOD.

  METHOD run.
    call( ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.include(`bar`);
  });

  it("method call, ok, with importing and changing", () => {
    const abap = `
CLASS bar DEFINITION.
  PUBLIC SECTION.
    METHODS run.
    METHODS call
      IMPORTING moo TYPE i
      CHANGING bar TYPE i.
ENDCLASS.

CLASS bar IMPLEMENTATION.
  METHOD call.
    RETURN.
  ENDMETHOD.

  METHOD run.
    data val type i.
    call(
      exporting moo = 2
      changing bar = val ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("value passed to method parameter is not compatible", () => {
    const abap = `
CLASS lcl_bar DEFINITION.
  PUBLIC SECTION.
    METHODS run IMPORTING index TYPE REF TO i.
ENDCLASS.

CLASS lcl_bar IMPLEMENTATION.
  METHOD run.
    run( 1 ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal("Method parameter type not compatible");
  });

  it("integer passed to date method parameter is not compatible", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS bar IMPORTING moo TYPE d.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD bar.
    DATA int TYPE i.
    bar( int ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal("Method parameter type not compatible");
  });

  it("int8 passed to float method parameter is not compatible", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS foo IMPORTING bar TYPE f.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD foo.
    DATA lv TYPE int8.
    foo( lv ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal("Method parameter type not compatible");
  });

  it("integer arithmetic result passed to date method parameter is not compatible", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS foo IMPORTING sdf TYPE d.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD foo.
    foo( sy-datum - 1 ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal("Method parameter type not compatible");
  });

  it("inline character literal passed to string method parameter is not compatible", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS open_issue IMPORTING iv_repository_id TYPE string.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD open_issue.
    DATA(lv_repository) = 'issue-numbering-1'.
    open_issue( iv_repository_id = lv_repository ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0]?.getMessage()).to.equal("Method parameter type not compatible, IV_REPOSITORY_ID");
  });

  it("checks the 30-character limit on local type declarations", () => {
    const limit = "t".repeat(30);
    const long = limit + "x";
    for (const name of [limit, long]) {
      for (const declaration of [
        `TYPES ${name} TYPE i.`,
        `TYPES ${name} TYPE STANDARD TABLE OF i WITH DEFAULT KEY.`,
        `TYPES: BEGIN OF ${name}, col TYPE i, END OF ${name}.`,
      ]) {
        const issues = runProgram(declaration);
        expect(issues.map(i => i.getMessage())).to.deep.equal(name === limit ? [] : ["Type name longer than 30 characters"]);
      }
    }
  });

  it("structure field name longer than 30 characters", () => {
    const abap = `
TYPES: BEGIN OF ty_bar,
         this_is_a_very_long_field_name_that_exceeds_the_limit TYPE i,
       END OF ty_bar.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal("Structure field name longer than 30 characters");
  });

  it("method parameter name longer than 30 characters", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS bar
      IMPORTING
        iv_require_last_completed_success TYPE abap_bool OPTIONAL.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD bar.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal("Method parameter name longer than 30 characters");
  });

  it("inline exception longer than 30 characters", () => {
    const abap = `
TRY.
CATCH zcx_stock_allocation INTO DATA(lo_nonnumeric_sales_document_error).
ENDTRY.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal("Inline exception name longer than 30 characters");
  });

  it("FORM name longer than 30 characters", () => {
    const abap = `
FORM unregister_native_hierseq_events.
ENDFORM.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal("FORM name longer than 30 characters");
  });

  it("negative character literal passed to NUMC method parameter is not compatible", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    TYPES ty_sales_item TYPE n LENGTH 6.
    METHODS bar IMPORTING moo TYPE ty_sales_item.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD bar.
    bar( '-1' ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal("Method parameter type not compatible");
  });

  it("date cannot be compared with integer 2", () => {
    const abap = `
DATA result TYPE abap_bool.
DATA date1 TYPE d.
DATA date2 TYPE d.
result = xsdbool( date1 < date2 + 2 ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.include("Arithmetic expression cannot be compared with non-numeric operand");
  });

  it("but this is okay, comparing date with constant", () => {
    const abap = `
DATA result TYPE abap_bool.
DATA date1 TYPE d.
DATA date2 TYPE d.
result = xsdbool( date1 < 2 ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("alphabetic character literal passed to NUMC method parameter is not compatible", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    TYPES ty_sales_item TYPE n LENGTH 6.
    METHODS bar IMPORTING moo TYPE ty_sales_item.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD bar.
    bar( 'A' ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal("Method parameter type not compatible");
  });

  it("alphabetic string literal passed to NUMC method parameter is not compatible", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    TYPES ty_sales_item TYPE n LENGTH 6.
    METHODS bar IMPORTING moo TYPE ty_sales_item.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD bar.
    bar( \`B\` ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal("Method parameter type not compatible");
  });

  it("inferred packed arithmetic is not compatible with differently typed method parameter", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    TYPES ty_quantity TYPE p LENGTH 8 DECIMALS 3.
    METHODS bar IMPORTING moo TYPE ty_quantity.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD bar.
    DATA iv_reserve TYPE ty_quantity.
    DATA val TYPE ty_quantity.
    DATA(lv_allocatable) = val - iv_reserve.
    bar( lv_allocatable ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal("Method parameter type not compatible");
  });

  it("READ TABLE without target and header line", () => {
    const abap = `
    DATA ii_node TYPE REF TO if_ixml_node.
    DATA mt_list TYPE STANDARD TABLE OF REF TO if_ixml_node WITH DEFAULT KEY.
    READ TABLE mt_list WITH KEY table_line = ii_node.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal("READ TABLE, define INTO or TRANSPORTING NO FIELDS");
  });

  it("READ TABLE TRANSPORTING NO FIELDS, ok", () => {
    const abap = `
    DATA ii_node TYPE REF TO if_ixml_node.
    DATA mt_list TYPE STANDARD TABLE OF REF TO if_ixml_node WITH DEFAULT KEY.
    READ TABLE mt_list WITH KEY table_line = ii_node TRANSPORTING NO FIELDS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("READ TABLE, INDEX should be simple", () => {
    const abap = `
  DATA mt_list TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
  DATA index TYPE REF TO i.
  READ TABLE mt_list INDEX index TRANSPORTING NO FIELDS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.contain("READ TABLE, INDEX must be simple");
  });

  it("READ TABLE INDEX on generic ANY TABLE, error", () => {
    const abap = `
DATA gt_data TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
DATA gr_data TYPE REF TO data.

FORM run.
  FIELD-SYMBOLS <any_tab> TYPE ANY TABLE.
  FIELD-SYMBOLS <line> TYPE any.

  ASSIGN gr_data->* TO <any_tab>.

* index access on a generic ANY TABLE: expected syntax error
  READ TABLE <any_tab> ASSIGNING <line> INDEX 1.
ENDFORM.

START-OF-SELECTION.
  APPEND 1 TO gt_data.
  GET REFERENCE OF gt_data INTO gr_data.
  PERFORM run.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.contain("index operations cannot be used");
    expect(issues[0].getStart().getRow()).to.equal(12);
  });

  it("READ TABLE, table_line, ok", () => {
    const abap = `
  DATA lt_body TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
  READ TABLE lt_body WITH KEY table_line = 'foobar' TRANSPORTING NO FIELDS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("READ TABLE, table_line substring key, ok", () => {
    const abap = `
CLASS lcl_keys DEFINITION.
  PUBLIC SECTION.
    METHODS check.
  PRIVATE SECTION.
    TYPES ty_key TYPE c LENGTH 26.
    DATA t_keys TYPE SORTED TABLE OF ty_key WITH UNIQUE KEY table_line.
ENDCLASS.

CLASS lcl_keys IMPLEMENTATION.
  METHOD check.
    TYPES ty_line TYPE c LENGTH 40.
    DATA lt_lines TYPE STANDARD TABLE OF ty_line WITH DEFAULT KEY.
    FIELD-SYMBOLS <line> TYPE ty_line.

    LOOP AT lt_lines ASSIGNING <line>.
      READ TABLE me->t_keys TRANSPORTING NO FIELDS
                            WITH TABLE KEY
                            table_line(26) = <line>(26).
      IF sy-subrc = 0.
        WRITE / 'found'.
      ENDIF.
    ENDLOOP.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(0);
  });

  it("READ TABLE TRANSPORTING table_line, elementary row type", () => {
    const abap = `
DATA itab TYPE STANDARD TABLE OF i WITH EMPTY KEY.
DATA wa TYPE i.
READ TABLE itab INDEX 1 INTO wa TRANSPORTING table_line.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("READ TABLE TRANSPORTING table_line, structured row type", () => {
    const abap = `
TYPES: BEGIN OF ty,
         field1 TYPE i,
       END OF ty.
DATA tab TYPE STANDARD TABLE OF ty WITH DEFAULT KEY.
DATA row TYPE ty.
READ TABLE tab INDEX 1 INTO row TRANSPORTING table_line.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("READ TABLE TRANSPORTING component, elementary row type, error", () => {
    const abap = `
DATA itab TYPE STANDARD TABLE OF i WITH EMPTY KEY.
DATA wa TYPE i.
READ TABLE itab INDEX 1 INTO wa TRANSPORTING foo.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal("READ TABLE, source not structured");
  });

  it("field BLAH is not part of structure", () => {
    const abap = `
TYPES: BEGIN OF ty_bar,
    tag TYPE string,
  END OF ty_bar.
DATA lt_map TYPE STANDARD TABLE OF ty_bar.
DATA iv_tag TYPE string.
READ TABLE lt_map WITH KEY blah = iv_tag TRANSPORTING NO FIELDS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(`Component "blah" not found in structure`);
  });

  it("field MOO is not part of structure", () => {
    const abap = `
  FIELD-SYMBOLS <bar> TYPE ANY TABLE.
  READ TABLE <bar> WITH KEY moo = 2 TRANSPORTING NO FIELDS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(`ComponentChain, not a structure, AnyType`);
  });

  it("shift in byte mode should produce syntax error", () => {
    const abap = `
    DATA lv_temp TYPE string.
    SHIFT lv_temp BY 1 PLACES LEFT IN BYTE MODE.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(`Shift, Target not hex like`);
  });

  it("shift in byte mode, ok", () => {
    const abap = `
    DATA lv_temp TYPE xstring.
    SHIFT lv_temp BY 1 PLACES LEFT IN BYTE MODE.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("sy-pdest", () => {
    const abap = `
    WRITE sy-pdest.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, read structured table with table_line", () => {
    const abap = `
TYPES: BEGIN OF ty_tab,
  a TYPE string,
  b TYPE string,
  END OF ty_tab.
DATA itab TYPE TABLE OF ty_tab.
DATA wa TYPE ty_tab.
READ TABLE itab TRANSPORTING NO FIELDS WITH TABLE KEY table_line = wa.
IF sy-subrc = 0.
  WRITE 'FOUND'.
ENDIF.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, infer type from dynamic chain", () => {
    const abap = `
CLASS lcl_bar DEFINITION.
  PUBLIC SECTION.
    METHODS bar.
ENDCLASS.
CLASS lcl_bar IMPLEMENTATION.
  METHOD bar.
    ASSIGN me->('foo') TO FIELD-SYMBOL(<bar>).
    <bar> = abap_true.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, csequence is char like", () => {
    const abap = `
CLASS lcl_foobar DEFINITION.
  PUBLIC SECTION.
    METHODS test EXPORTING ev_foo TYPE csequence.
ENDCLASS.
CLASS lcl_foobar IMPLEMENTATION.
  METHOD test.
    SHIFT ev_foo LEFT DELETING LEADING space.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("expect error, field not in structure", () => {
    const abap = `
CLASS lcl_bar DEFINITION.
  PUBLIC SECTION.
    TYPES: BEGIN OF ty_type,
             field TYPE i,
           END OF ty_type.
    METHODS run.
    METHODS bar IMPORTING foo TYPE ty_type.
ENDCLASS.

CLASS lcl_bar IMPLEMENTATION.
  METHOD run.
    bar( VALUE #( something_very_wrong_bad = 2 ) ).
  ENDMETHOD.

  METHOD bar.
    RETURN.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.contain("something_very_wrong_bad");
  });

  it("expect error, parameter not supplied in constructor call, via NEW", () => {
    const abap = `
CLASS lcl_stream DEFINITION.
  PUBLIC SECTION.
    METHODS constructor IMPORTING iv_str TYPE string.
    METHODS take_matching RETURNING VALUE(ro_stream) TYPE REF TO lcl_stream.
ENDCLASS.

CLASS lcl_stream IMPLEMENTATION.
  METHOD constructor.
  ENDMETHOD.

  METHOD take_matching.
    ro_stream = NEW #( ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.contain("must be supplied");
  });

  it("local friends", () => {
    const abap = `
  CLASS ltcl_find_prefix DEFINITION DEFERRED.
  CLASS zcl_oapi_main DEFINITION LOCAL FRIENDS ltcl_find_prefix.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0]?.getMessage()).to.contain("Class ZCL_OAPI_MAIN not found");
  });

  it("CALL METHOD, expect method not found error", () => {
    const abap = `
  CLASS lcl_bar DEFINITION.
  ENDCLASS.
  CLASS lcl_bar IMPLEMENTATION.
  ENDCLASS.

  DATA out TYPE REF TO lcl_bar.
  CALL METHOD out->something( ).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0]?.getMessage().toUpperCase()).to.contain("SOMETHING");
  });

  it("unassign, field not found", () => {
    const abap = "UNASSIGN <foobar>.";
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.include("<foobar>");
  });

  it("GET CURSOR FIELD, field not found", () => {
    const abap = "GET CURSOR FIELD result.";
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.include("result");
  });

  it("deep structure in value assignment", () => {
    const abap = `
TYPES:
  BEGIN OF ty_foo,
    BEGIN OF a,
      c TYPE c,
      i TYPE i,
    END OF a,
  END OF ty_foo.
DATA(ls_foo) = VALUE ty_foo( a-c = 'X' ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equals(undefined);
  });

  it("static method cannot access instance variables, expect error", () => {
    const abap = `
CLASS lcl_poc DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS publish.
  PRIVATE SECTION.
    DATA gv_token TYPE string.
    CLASS-DATA var TYPE string.
ENDCLASS.

CLASS lcl_poc IMPLEMENTATION.
  METHOD publish.
    WRITE gv_token.
    WRITE var.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    const message = issues[0]?.getMessage();
    expect(message).to.not.equal(undefined);
    expect(message).to.contain("gv_token");
  });

  it("shadowing parameter, ok", () => {
    const abap = `
CLASS lcl_poc DEFINITION.
  PUBLIC SECTION.
    DATA var TYPE string.
    METHODS publish IMPORTING var TYPE i.
ENDCLASS.

CLASS lcl_poc IMPLEMENTATION.
  METHOD publish.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equals(undefined);
  });

  it("shadowing, ok", () => {
    const abap = `
CLASS lcl_poc DEFINITION.
  PUBLIC SECTION.
    DATA var TYPE string.
    METHODS publish.
ENDCLASS.

CLASS lcl_poc IMPLEMENTATION.
  METHOD publish.
    DATA var TYPE string.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equals(undefined);
  });

  it("LIKE variable that is not visible, ok", () => {
    const abap = `
CLASS lcl_poc DEFINITION.
  PRIVATE SECTION.
    DATA var TYPE string.
    CLASS-METHODS publish.
ENDCLASS.

CLASS lcl_poc IMPLEMENTATION.
  METHOD publish.
    DATA foo LIKE var.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equals(undefined);
  });

  it.skip("Error, overlapping names", () => {
    const abap = `
CLASS lcl_poc DEFINITION.
  PRIVATE SECTION.
    TYPES var TYPE i.
    DATA var TYPE string.
ENDCLASS.

CLASS lcl_poc IMPLEMENTATION.
ENDCLASS.`;
    const issues = runProgram(abap);
    const message = issues[0]?.getMessage();
    expect(message).to.not.equal(undefined);
    expect(message).to.contain("var");
  });

  it("Infer type, READ TABLE REFERENCE INTO", () => {
    const abap = `
TYPES: BEGIN OF ty_node,
         index TYPE i,
       END OF ty_node.
DATA lt_new_nodes TYPE STANDARD TABLE OF ty_node WITH EMPTY KEY.
READ TABLE lt_new_nodes INDEX 1 REFERENCE INTO DATA(lr_new_node).
lr_new_node->index = 1.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equals(undefined);
  });

  it("access static variable from interface in static method, ok", () => {
    const abap = `
INTERFACE lif.
  CLASS-DATA foobar TYPE i.
ENDINTERFACE.

CLASS foo DEFINITION.
  PUBLIC SECTION.
    INTERFACES lif.
    CLASS-METHODS bar.
ENDCLASS.

CLASS foo IMPLEMENTATION.
  METHOD bar.
    WRITE lif~foobar.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equals(undefined);
  });

  it("SELECT UNION, voided tables", () => {
    const abap = `
  SELECT field1 FROM foo
  UNION
  SELECT field1 FROM bar
  INTO TABLE @DATA(lt_event).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equals(undefined);
  });

  it.skip("access instance variable from interface in static method, error", () => {
    const abap = `
INTERFACE lif.
  DATA foobar TYPE i.
ENDINTERFACE.

CLASS foo DEFINITION.
  PUBLIC SECTION.
    INTERFACES lif.
    CLASS-METHODS bar.
ENDCLASS.

CLASS foo IMPLEMENTATION.
  METHOD bar.
    WRITE lif~foobar.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    const message = issues[0]?.getMessage();
    expect(message).to.not.equal(undefined);
    expect(message).to.contain("foobar");
  });

  it("cyclic constant to the interface itself", () => {
    const abap = `
INTERFACE lif_bar.
  CONSTANTS err TYPE i VALUE 1.
  CONSTANTS std TYPE i VALUE lif_bar=>err.
ENDINTERFACE.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equals(undefined);
  });

  it("ENUM structure, ok", () => {
    const abap = `
  TYPES ty_object_type TYPE c LENGTH 4.
  TYPES:
    BEGIN OF ENUM ty_foo STRUCTURE unit BASE TYPE ty_object_type,
      invalid VALUE IS INITIAL,
      class   VALUE 'CLAS',
    END OF ENUM ty_foo STRUCTURE unit.
  TYPES:
    BEGIN OF ENUM ty_bar STRUCTURE kind BASE TYPE ty_object_type,
      invalid VALUE IS INITIAL,
      method  VALUE 'METH',
    END OF ENUM ty_bar STRUCTURE kind.
  DATA foo TYPE ty_foo.
  WRITE unit-invalid.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equals(undefined);
  });

  it("CREATE OBJECT, allow ANY", () => {
    const abap = `
CLASS lcl_bar DEFINITION.
  PUBLIC SECTION.
    METHODS foo CHANGING co_object TYPE any.
ENDCLASS.

CLASS lcl_bar IMPLEMENTATION.
  METHOD foo.
    CREATE OBJECT co_object TYPE ('sdfsd').
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equals(undefined);
  });

  it("Two class definitions with same name", () => {
    const abap = `
CLASS lcl_in DEFINITION.
ENDCLASS.
CLASS lcl_in IMPLEMENTATION.
ENDCLASS.

CLASS lcl_in DEFINITION.
ENDCLASS.
CLASS lcl_in IMPLEMENTATION.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.include("already defined");
  });

  it("Read simple table into ref, expect syntax error", () => {
    const abap = `
  DATA tab TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
  DATA ref TYPE REF TO object.
  READ TABLE tab INTO ref INDEX 1.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.contain("Incompatible");
  });

  it("Read table, ok", () => {
    const abap = `
  DATA tab TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
  DATA ref TYPE i.
  READ TABLE tab INTO ref INDEX 1.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equals(undefined);
  });

  it("INCLUDE TYPE via GROUPNAME", () => {
    const tabl1 = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_TABL" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD02V>
    <TABNAME>ZTABL1</TABNAME>
    <DDLANGUAGE>E</DDLANGUAGE>
    <TABCLASS>INTTAB</TABCLASS>
    <LANGDEP>X</LANGDEP>
    <DDTEXT>test</DDTEXT>
    <EXCLASS>1</EXCLASS>
   </DD02V>
   <DD03P_TABLE>
    <DD03P>
     <FIELDNAME>.INCLUDE</FIELDNAME>
     <ADMINFIELD>0</ADMINFIELD>
     <PRECFIELD>ZTABL2</PRECFIELD>
     <MASK>      S</MASK>
     <DDTEXT>test</DDTEXT>
     <COMPTYPE>S</COMPTYPE>
     <GROUPNAME>GROUP_NAME</GROUPNAME>
    </DD03P>
    <DD03P>
     <FIELDNAME>FIELD1</FIELDNAME>
     <ADMINFIELD>0</ADMINFIELD>
     <INTTYPE>g</INTTYPE>
     <INTLEN>000008</INTLEN>
     <DATATYPE>STRG</DATATYPE>
     <MASK>  STRG</MASK>
    </DD03P>
   </DD03P_TABLE>
  </asx:values>
 </asx:abap>
</abapGit>`;
    const tabl2 = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_TABL" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD02V>
    <TABNAME>ZTABL2</TABNAME>
    <DDLANGUAGE>E</DDLANGUAGE>
    <TABCLASS>INTTAB</TABCLASS>
    <DDTEXT>test</DDTEXT>
    <EXCLASS>1</EXCLASS>
   </DD02V>
   <DD03P_TABLE>
    <DD03P>
     <FIELDNAME>FIELD2</FIELDNAME>
     <ADMINFIELD>0</ADMINFIELD>
     <INTTYPE>g</INTTYPE>
     <INTLEN>000008</INTLEN>
     <DATATYPE>STRG</DATATYPE>
     <MASK>  STRG</MASK>
    </DD03P>
   </DD03P_TABLE>
  </asx:values>
 </asx:abap>
</abapGit>`;

    const code = `
INTERFACE zintf PUBLIC.
  TYPES: BEGIN OF ty_foo,
    moo TYPE string.
    INCLUDE TYPE ztabl1-group_name AS blah.
  TYPES END OF ty_foo.
ENDINTERFACE.`;

    const issues = runMulti([
      {filename: "ztabl1.tabl.xml", contents: tabl1},
      {filename: "ztabl2.tabl.xml", contents: tabl2},
      {filename: "zintf.intf.abap", contents: code}]);
    expect(issues.length).to.equals(0);
  });

  it("LIKE RANGE OF local var", () => {
    const abap = `
    DATA report TYPE c LENGTH 1.
    DATA ltr_report LIKE RANGE OF report.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equals(undefined);
  });

  it("interface constant referenced via class", () => {
    const abap = `
  INTERFACE lif.
    CONSTANTS const TYPE i VALUE 2.
  ENDINTERFACE.

  CLASS lcl DEFINITION.
    PUBLIC SECTION.
      INTERFACES lif.
  ENDCLASS.
  CLASS lcl IMPLEMENTATION.
  ENDCLASS.

  WRITE lcl=>lif~const.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equals(undefined);
  });

  it("SELECT SINGLE, inner join", () => {
    const tabl3 = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_TABL" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD02V>
    <TABNAME>ZTABL3</TABNAME>
    <DDLANGUAGE>E</DDLANGUAGE>
    <TABCLASS>TRANSP</TABCLASS>
    <CLIDEP>X</CLIDEP>
    <DDTEXT>test</DDTEXT>
    <CONTFLAG>A</CONTFLAG>
    <EXCLASS>1</EXCLASS>
   </DD02V>
   <DD09L>
    <TABNAME>ZTABL3</TABNAME>
    <AS4LOCAL>A</AS4LOCAL>
    <TABKAT>0</TABKAT>
    <TABART>APPL0</TABART>
    <BUFALLOW>N</BUFALLOW>
   </DD09L>
   <DD03P_TABLE>
    <DD03P>
     <FIELDNAME>MANDT</FIELDNAME>
     <KEYFLAG>X</KEYFLAG>
     <ROLLNAME>MANDT</ROLLNAME>
     <ADMINFIELD>0</ADMINFIELD>
     <NOTNULL>X</NOTNULL>
     <COMPTYPE>E</COMPTYPE>
    </DD03P>
    <DD03P>
     <FIELDNAME>KEYFIELD3</FIELDNAME>
     <KEYFLAG>X</KEYFLAG>
     <ADMINFIELD>0</ADMINFIELD>
     <INTTYPE>C</INTTYPE>
     <INTLEN>000020</INTLEN>
     <NOTNULL>X</NOTNULL>
     <DATATYPE>CHAR</DATATYPE>
     <LENG>000010</LENG>
     <MASK>  CHAR</MASK>
    </DD03P>
    <DD03P>
     <FIELDNAME>VALUEFIELD3</FIELDNAME>
     <ADMINFIELD>0</ADMINFIELD>
     <INTTYPE>C</INTTYPE>
     <INTLEN>000020</INTLEN>
     <DATATYPE>CHAR</DATATYPE>
     <LENG>000010</LENG>
     <MASK>  CHAR</MASK>
    </DD03P>
   </DD03P_TABLE>
  </asx:values>
 </asx:abap>
</abapGit>`;
    const tabl4 = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_TABL" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD02V>
    <TABNAME>ZTABL4</TABNAME>
    <DDLANGUAGE>E</DDLANGUAGE>
    <TABCLASS>TRANSP</TABCLASS>
    <CLIDEP>X</CLIDEP>
    <DDTEXT>test</DDTEXT>
    <CONTFLAG>A</CONTFLAG>
    <EXCLASS>1</EXCLASS>
   </DD02V>
   <DD09L>
    <TABNAME>ZTABL4</TABNAME>
    <AS4LOCAL>A</AS4LOCAL>
    <TABKAT>0</TABKAT>
    <TABART>APPL0</TABART>
    <BUFALLOW>N</BUFALLOW>
   </DD09L>
   <DD03P_TABLE>
    <DD03P>
     <FIELDNAME>MANDT</FIELDNAME>
     <KEYFLAG>X</KEYFLAG>
     <ROLLNAME>MANDT</ROLLNAME>
     <ADMINFIELD>0</ADMINFIELD>
     <NOTNULL>X</NOTNULL>
     <COMPTYPE>E</COMPTYPE>
    </DD03P>
    <DD03P>
     <FIELDNAME>KEYFIELD4</FIELDNAME>
     <KEYFLAG>X</KEYFLAG>
     <ADMINFIELD>0</ADMINFIELD>
     <INTTYPE>C</INTTYPE>
     <INTLEN>000020</INTLEN>
     <NOTNULL>X</NOTNULL>
     <DATATYPE>CHAR</DATATYPE>
     <LENG>000010</LENG>
     <MASK>  CHAR</MASK>
    </DD03P>
    <DD03P>
     <FIELDNAME>VALUEFIELD4</FIELDNAME>
     <ADMINFIELD>0</ADMINFIELD>
     <INTTYPE>C</INTTYPE>
     <INTLEN>000020</INTLEN>
     <DATATYPE>CHAR</DATATYPE>
     <LENG>000010</LENG>
     <MASK>  CHAR</MASK>
    </DD03P>
   </DD03P_TABLE>
  </asx:values>
 </asx:abap>
</abapGit>`;

    const code = `
DATA lv_val TYPE string.
SELECT SINGLE ztabl3~valuefield3 INTO lv_val
  FROM ztabl3
  INNER JOIN ztabl4 ON ztabl3~keyfield3 = ztabl4~keyfield4
  WHERE ztabl4~valuefield4 = 'ABC'.`;

    const issues = runMulti([
      {filename: "ztabl3.tabl.xml", contents: tabl3},
      {filename: "ztabl4.tabl.xml", contents: tabl4},
      {filename: "zinner.prog.abap", contents: code}]);
    expect(issues.length).to.equals(0);
  });

  it("ASSING CASTING TYPE C", () => {
    const abap = `
    FIELD-SYMBOLS <dest> TYPE any.
    DATA bah TYPE c LENGTH 10.
    ASSIGN bah TO <dest> CASTING TYPE c.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equals(undefined);
  });

  it("Aliased attribute from super class", () => {
    const abap = `
INTERFACE lif.
  DATA go_dyn TYPE string.
ENDINTERFACE.

CLASS sup DEFINITION.
  PUBLIC SECTION.
    INTERFACES lif.
    ALIASES go_dyn FOR lif~go_dyn.
ENDCLASS.
CLASS sup IMPLEMENTATION.
ENDCLASS.

CLASS child DEFINITION INHERITING FROM sup.
  PUBLIC SECTION.
    METHODS bar.
ENDCLASS.
CLASS child IMPLEMENTATION.
  METHOD bar.
    WRITE go_dyn.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equals(undefined);
  });

  it("long CALL METHOD", () => {
    const abap = `
INTERFACE lifserver.
  METHODS encode.
ENDINTERFACE.

INTERFACE lif.
  DATA go_server TYPE REF TO lifserver.
ENDINTERFACE.

CLASS env DEFINITION.
  PUBLIC SECTION.
    CLASS-DATA instance TYPE REF TO lif.
ENDCLASS.
CLASS env IMPLEMENTATION.
ENDCLASS.

CALL METHOD env=>instance->go_server->encode.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equals(undefined);
  });

  it("voided method call, ok", () => {
    const abap = `CALL METHOD cl_abap_elemdescr=>('GET_INT8').`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equals(undefined);
  });

  it("incompatible type, tab supplied to string parameter", () => {
    const abap = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS method1 IMPORTING str TYPE string.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD method1.
    DATA tab TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
    method1( tab ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.contain("not compatible");
  });

  it("type checking void and header lines", () => {
    const abap = `
TYPES: BEGIN OF type,
         language TYPE string,
       END OF type.
DATA it_language TYPE STANDARD TABLE OF type WITH HEADER LINE.
DATA it_t002t TYPE STANDARD TABLE OF t002t WITH HEADER LINE.
it_language-language = it_t002t-sptxt.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equals(undefined);
  });

  it("type checking, WRITE internal table should give error", () => {
    const abap = `
DATA tab TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
WRITE tab.`;
    const issues = runProgram(abap);
    expect(issues[0].getMessage()).to.contain("not character like");
  });

  it("type checking, WRITE integer, ok", () => {
    const abap = `
    DATA int TYPE i.
    WRITE int.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equals(undefined);
  });

  it("type checking, WRITE xstring, ok", () => {
    const abap = `
    DATA lv_xstring TYPE xstring.
    WRITE lv_xstring.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equals(undefined);
  });

  it("type checking, WRITE hex, ok", () => {
    const abap = `
    DATA lv_hex TYPE x LENGTH 6.
    WRITE lv_hex.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equals(undefined);
  });

  it("type checking, WRITE float, ok", () => {
    const abap = `
    DATA float TYPE f.
    float = 12345.
    WRITE float.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equals(undefined);
  });

  it("type checking, WRITE date TO string, error", () => {
    const abap = `
DATA bar TYPE string.
DATA p_date TYPE d.
WRITE p_date TO bar.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.contain(`"bar" must be a character-like field`);
  });

  it("type checking, WRITE TO fixed character-like targets, ok", () => {
    const abap = `
DATA char TYPE c LENGTH 10.
DATA numeric TYPE n LENGTH 10.
DATA date TYPE d.
DATA time TYPE t.
WRITE '1' TO char.
WRITE '1' TO numeric.
WRITE '1' TO date.
WRITE '1' TO time.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("type checking, WRITE TO generic field-symbol, ok", () => {
    const abap = `
FIELD-SYMBOLS <fs> TYPE any.
DATA p_date TYPE d.
WRITE p_date TO <FS>.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("type checking, WRITE TO generic clike parameter, ok", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS bar
      EXPORTING
        VALUE(ev_text) TYPE clike.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD bar.
    WRITE 'hello' TO ev_text.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("WRITE numeric, ok", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS bar IMPORTING num TYPE numeric.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD bar.
    WRITE num.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equals(undefined);
  });

  it("attribute from interface, ok", () => {
    const abap = `
INTERFACE intf.
  DATA foo TYPE i.
ENDINTERFACE.

CLASS bar DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS moo RETURNING VALUE(asdf) TYPE REF TO intf.
ENDCLASS.
CLASS bar IMPLEMENTATION.
  METHOD moo.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  WRITE / bar=>moo( )->foo.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equals(undefined);
  });

  it("write, table with header line, ok", () => {
    const abap = `
    DATA tab TYPE STANDARD TABLE OF string WITH HEADER LINE.
    WRITE tab.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equals(undefined);
  });

  it("type error when calling lines()", () => {
    const abap = `
    DATA int TYPE i.
    WRITE lines( int ).`;
    const issues = runProgram(abap);
    expect(issues[0].getMessage()).to.contain("not compatible");
  });

  it("Error, using variable defined in LET outside expression", () => {
    const abap = `
  TYPES ty_tab TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
  DATA(result) = VALUE ty_tab(
    ( COND string( LET current_count = 2 IN
      WHEN current_count = 1 THEN |{ current_count }|
      ELSE |{ current_count }| )
    ) ).
  WRITE current_count.`;
    const issues = runProgram(abap);
    expect(issues[0].getMessage()).to.contain(`"current_count" not found`);
  });

  it("Error, using already declared", () => {
    const abap = `
  DATA current_count TYPE i.
  TYPES ty_tab TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
  DATA(result) = VALUE ty_tab(
    ( COND string( LET current_count = 2 IN
      WHEN current_count = 1 THEN |{ current_count }|
      ELSE |{ current_count }| )
    ) ).
    `;
    const issues = runProgram(abap);
    expect(issues[0].getMessage()).to.contain("current_count already defined");
  });

  it("Error, variable not found", () => {
    const abap = `
  DATA(result) = VALUE string_table( FOR i = 0 UNTIL i = 42 ( || ) ).
  WRITE i.`;
    const issues = runProgram(abap);
    expect(issues[0].getMessage()).to.contain(`"i" not found`);
  });

  it("ok, strlen typing with voided header line table", () => {
    const abap = `
    DATA p_new_where LIKE TABLE OF voided WITH HEADER LINE.
    WRITE strlen( p_new_where ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, strlen typing with string header line table", () => {
    const abap = `
    DATA p_new_where TYPE TABLE OF string WITH HEADER LINE.
    WRITE strlen( p_new_where ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, strlen typing with string header line table", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS call IMPORTING foo TYPE string.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD call.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  DATA p_new_where TYPE voided WITH HEADER LINE.
  lcl=>call( p_new_where ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("Error, variable not compatible", () => {
    const abap = `
  CLASS lcl1 DEFINITION.
  ENDCLASS.

  CLASS lcl1 IMPLEMENTATION.
  ENDCLASS.

  CLASS lcl2 DEFINITION.
    PUBLIC SECTION.
      CLASS-METHODS method1 IMPORTING ref2 TYPE REF TO lcl2.
  ENDCLASS.

  CLASS lcl2 IMPLEMENTATION.
    METHOD method1.
    ENDMETHOD.
  ENDCLASS.

  START-OF-SELECTION.
    DATA ref1 TYPE REF TO lcl1.
    lcl2=>method1( ref1 ).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.contain(`not compatible`);
  });

  it("inheritance, types ok", () => {
    const abap = `
  CLASS lcl1 DEFINITION.
  ENDCLASS.

  CLASS lcl1 IMPLEMENTATION.
  ENDCLASS.

  CLASS lcl2 DEFINITION INHERITING FROM lcl1.
    PUBLIC SECTION.
      CLASS-METHODS method1 IMPORTING ref2 TYPE REF TO lcl1.
  ENDCLASS.

  CLASS lcl2 IMPLEMENTATION.
    METHOD method1.
    ENDMETHOD.
  ENDCLASS.

  START-OF-SELECTION.
    DATA ref2 TYPE REF TO lcl2.
    lcl2=>method1( ref2 ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("implements interface, types ok", () => {
    const abap = `
  INTERFACE lif1.
  ENDINTERFACE.

  CLASS lcl2 DEFINITION.
    PUBLIC SECTION.
      INTERFACES lif1.
      CLASS-METHODS method1 IMPORTING ref2 TYPE REF TO lif1.
  ENDCLASS.

  CLASS lcl2 IMPLEMENTATION.
    METHOD method1.
    ENDMETHOD.
  ENDCLASS.

  START-OF-SELECTION.
    DATA ref2 TYPE REF TO lcl2.
    lcl2=>method1( ref2 ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("returning class implemementing intf, types ok", () => {
    const abap = `
  INTERFACE lif1.
  ENDINTERFACE.

  CLASS lcl2 DEFINITION.
    PUBLIC SECTION.
      INTERFACES lif1.
      CLASS-METHODS method1 RETURNING VALUE(ref) TYPE REF TO lcl2.
  ENDCLASS.

  CLASS lcl2 IMPLEMENTATION.
    METHOD method1.
    ENDMETHOD.
  ENDCLASS.

  START-OF-SELECTION.
    DATA ref2 TYPE REF TO lif1.
    ref2 = lcl2=>method1( ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("move, types ok", () => {
    const abap = `
  CLASS cxx_root DEFINITION.
  ENDCLASS.

  CLASS cxx_root IMPLEMENTATION.
  ENDCLASS.

  START-OF-SELECTION.
    DATA previous_exception TYPE REF TO cxx_root.
    DATA exception TYPE REF TO cxx_root.
    previous_exception = exception.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("move, types ok, 2", () => {
    const abap = `
CLASS logger DEFINITION.
  PUBLIC SECTION.
    METHODS drill_down_into_exception
      IMPORTING
        exception TYPE REF TO cx_root.
ENDCLASS.

CLASS logger IMPLEMENTATION.
  METHOD drill_down_into_exception.
    DATA previous_exception TYPE REF TO cx_root.
    previous_exception = exception.
  ENDMETHOD.
ENDCLASS.`;

    const root = `CLASS cx_root DEFINITION ABSTRACT PUBLIC.
ENDCLASS.
CLASS cx_root IMPLEMENTATION.
ENDCLASS.`;

    const issues = runMulti([
      {filename: "logger.clas.abap", contents: abap},
      {filename: "cx_root.clas.abap", contents: root}]);
    expect(issues.length).to.equals(0);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("move, void to other void, types ok", () => {
    const abap = `
    DATA v1 TYPE REF TO void1.
    DATA v2 TYPE REF TO void2.
    v1 = v2.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("cast, types ok", () => {
    const abap = `
  CLASS lcl1 DEFINITION.
  ENDCLASS.
  CLASS lcl1 IMPLEMENTATION.
  ENDCLASS.

  CLASS lcl2 DEFINITION INHERITING FROM lcl1.
  ENDCLASS.
  CLASS lcl2 IMPLEMENTATION.
  ENDCLASS.

  START-OF-SELECTION.
    DATA ref1 TYPE REF TO lcl1.
    DATA ref2 TYPE REF TO lcl2.
    ref2 ?= ref1.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("READ TABLE, types ok, no error", () => {
    const abap = `
INTERFACE lif_sxml_attribute.
  TYPES attributes TYPE STANDARD TABLE OF REF TO lif_sxml_attribute WITH DEFAULT KEY.
ENDINTERFACE.

START-OF-SELECTION.
  DATA lt_attributes TYPE lif_sxml_attribute=>attributes.
  DATA li_attribute TYPE REF TO lif_sxml_attribute.
  READ TABLE lt_attributes INDEX 1 INTO li_attribute.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("move, inherit, types ok", () => {
    const abap = `
CLASS logger DEFINITION.
  PUBLIC SECTION.
    METHODS drill_down_into_exception
      IMPORTING
        exception TYPE REF TO cx_root.
ENDCLASS.

CLASS logger IMPLEMENTATION.
  METHOD drill_down_into_exception.
    DATA dyn TYPE REF TO cx_sy_dyn_call_error.
    drill_down_into_exception( exception = dyn ).
  ENDMETHOD.
ENDCLASS.`;

    const root = `CLASS cx_root DEFINITION ABSTRACT PUBLIC.
ENDCLASS.
CLASS cx_root IMPLEMENTATION.
ENDCLASS.`;

    const dynamic = `CLASS cx_dynamic_check DEFINITION PUBLIC INHERITING FROM cx_root.
ENDCLASS.
CLASS cx_dynamic_check IMPLEMENTATION.
ENDCLASS.`;

    const dyn_call = `CLASS cx_sy_dyn_call_error DEFINITION PUBLIC INHERITING FROM cx_dynamic_check.
ENDCLASS.
CLASS cx_sy_dyn_call_error IMPLEMENTATION.
ENDCLASS.`;

    const issues = runMulti([
      {filename: "logger.clas.abap", contents: abap},
      {filename: "cx_root.clas.abap", contents: root},
      {filename: "cx_dynamic_check.clas.abap", contents: dynamic},
      {filename: "cx_sy_dyn_call_error.clas.abap", contents: dyn_call},
    ]);
    expect(issues.length).to.equals(0);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("NEW, infer type, ok", () => {
    const abap = `
  CLASS lcl_reader DEFINITION.
  ENDCLASS.
  CLASS lcl_reader IMPLEMENTATION.
  ENDCLASS.
  START-OF-SELECTION.
    DATA lo_reader TYPE REF TO lcl_reader.
    lo_reader = NEW #( ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("deferred, ok", () => {
    const abap = `
INTERFACE zif_abapgit_log DEFERRED.

CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS constructor IMPORTING ii_log TYPE REF TO zif_abapgit_log OPTIONAL.
    DATA mi_log TYPE REF TO zif_abapgit_log READ-ONLY.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD constructor.
    me->mi_log = ii_log.
  ENDMETHOD.
ENDCLASS.

INTERFACE zif_abapgit_log.
ENDINTERFACE.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("CALL METHOD with basic reference, method not found, expect error", () => {
    const abap = `
CLASS logger DEFINITION.
  PUBLIC SECTION.
    METHODS drill_down_into_exception
      IMPORTING
        exception TYPE REF TO cx_root.
ENDCLASS.

CLASS logger IMPLEMENTATION.
  METHOD drill_down_into_exception.
    CALL METHOD exception->sdfsdfsdfs.
  ENDMETHOD.
ENDCLASS.`;

    const root = `CLASS cx_root DEFINITION ABSTRACT PUBLIC.
ENDCLASS.
CLASS cx_root IMPLEMENTATION.
ENDCLASS.`;

    const issues = runMulti([
      {filename: "logger.clas.abap", contents: abap},
      {filename: "cx_root.clas.abap", contents: root},
    ]);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.include("not found");
    expect(issues[0].getMessage()).to.include("sdfsdfsdfs");
  });

  it("FOR ALL ENTRIES IN []", () => {
    const abap = `
    DATA lt_ltext TYPE STANDARD TABLE OF testtest.
    DATA gt_box1 TYPE STANDARD TABLE OF testtest.
    SELECT spras FROM testtest INTO TABLE lt_ltext
          FOR ALL ENTRIES IN gt_box1[]
          WHERE spras = sy-langu
          AND   field = gt_box1-field.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("Infer switch type to string", () => {
    const abap = `
  DATA asset_type TYPE string.
  DATA(result) = SWITCH #(
    asset_type
    WHEN 'CSS' THEN |sdf|
    WHEN 'HTML' THEN |sdf|
    ELSE |sdf| ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("WRITE col_group.", () => {
    const abap = `WRITE col_group.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("MATCH OFFSET inline", () => {
    const abap = `DATA lv_uri TYPE string.
  FIND FIRST OCCURRENCE OF '/' IN SECTION OFFSET 7 OF lv_uri IGNORING CASE MATCH OFFSET DATA(lv_end_site_offset).
  WRITE lv_end_site_offset.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("FIND IN SECTION LENGTH, MATCH LENGTH inline", () => {
    const abap = `DATA lv_text TYPE string.
  FIND 'a' IN SECTION LENGTH 3 OF lv_text MATCH LENGTH DATA(lv_length).
  WRITE lv_length.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("FIND IN SECTION LENGTH, MATCH LENGTH, error expected, not found", () => {
    const abap = `DATA lv_text TYPE string.
  FIND 'a' IN SECTION OFFSET 1 LENGTH 3 OF lv_text MATCH LENGTH lv_length.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.include("lv_length");
  });

  it("CALL METHOD, error expected, parameter not found", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS get_token
      IMPORTING
        iv_username TYPE string.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD get_token.
    CALL METHOD lcl=>get_token
      EXPORTING
        not_valid = 'abc'.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(2);
    expect(issues[0].getMessage()).to.contain(`NOT_VALID`);
  });

  it("duplicate in CATCH", () => {
    const abap = `
  TRY.
    CATCH cx_root cx_root.
  ENDTRY.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.contain(`Duplicate`);
  });

  it("CATCH multiple exceptions INTO reference", () => {
    const abap = `CLASS cx_sy_dyn_call_error DEFINITION INHERITING FROM cx_root.
ENDCLASS.
CLASS cx_sy_dyn_call_error IMPLEMENTATION.
ENDCLASS.
CLASS cx_sy_itab_line_not_found DEFINITION INHERITING FROM cx_root.
ENDCLASS.
CLASS cx_sy_itab_line_not_found IMPLEMENTATION.
ENDCLASS.

TRY.
  CATCH cx_sy_dyn_call_error cx_sy_itab_line_not_found INTO DATA(lo_exc).
ENDTRY.
TRY.
  CATCH cx_sy_dyn_call_error cx_sy_itab_line_not_found INTO lo_exc.
ENDTRY.`;

    const root = `CLASS cx_root DEFINITION ABSTRACT PUBLIC.
ENDCLASS.
CLASS cx_root IMPLEMENTATION.
ENDCLASS.`;

    const issues = runMulti([
      {filename: "zfoobar.prog.abap", contents: abap},
      {filename: "cx_root.clas.abap", contents: root},
    ]);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("CATCH into subclass reference, syntax error", () => {
    const abap = `
CLASS cx_root DEFINITION ABSTRACT.
ENDCLASS.
CLASS cx_root IMPLEMENTATION.
ENDCLASS.
CLASS cx_static_check DEFINITION INHERITING FROM cx_root.
ENDCLASS.
CLASS cx_static_check IMPLEMENTATION.
ENDCLASS.
CLASS lcx_error DEFINITION INHERITING FROM cx_static_check.
ENDCLASS.
CLASS lcx_error IMPLEMENTATION.
ENDCLASS.

DATA lx_error TYPE REF TO lcx_error.
TRY.
    CATCH cx_static_check INTO lx_error.
ENDTRY.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.contain(`CATCH target not compatible`);
  });

  it("Error, split table target must be character like", () => {
    const abap = `
    DATA str TYPE string.
    DATA int_tab TYPE TABLE OF i.
    str = '1 2 10'.
    SPLIT str AT space INTO TABLE int_tab.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.contain(`Incompatible`);
  });

  it("split, ok, voided", () => {
    const abap = `
    DATA str TYPE string.
    DATA int_tab TYPE voided.
    str = '1 2 10'.
    SPLIT str AT space INTO TABLE int_tab.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("split, byte mode, ok, byte like targets", () => {
    const abap = `
    DATA data TYPE xstring.
    DATA sep TYPE x LENGTH 1.
    DATA first TYPE xstring.
    DATA second TYPE x LENGTH 4.
    SPLIT data AT sep INTO first second IN BYTE MODE.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("split, byte mode, ok, into table", () => {
    const abap = `
    DATA data TYPE xstring.
    DATA tab TYPE STANDARD TABLE OF xstring WITH EMPTY KEY.
    SPLIT data AT data INTO TABLE tab IN BYTE MODE.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("split, byte mode, ok, inline targets are xstring", () => {
    const abap = `
    DATA data TYPE xstring.
    DATA len TYPE i.
    SPLIT data AT data INTO DATA(first) DATA(second) IN BYTE MODE.
    len = xstrlen( first ).
    len = xstrlen( second ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("split, byte mode, ok, inline table of xstring", () => {
    const abap = `
    DATA data TYPE xstring.
    DATA len TYPE i.
    DATA row TYPE xstring.
    SPLIT data AT data INTO TABLE DATA(tab) IN BYTE MODE.
    LOOP AT tab INTO DATA(inline).
      len = xstrlen( inline ).
    ENDLOOP.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("split, byte mode, ok, generic parameters", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS run
      IMPORTING input TYPE xsequence
      CHANGING
        first  TYPE data
        second TYPE any.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD run.
    SPLIT input AT input INTO first second IN BYTE MODE.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("split, byte mode, error, character like target", () => {
    const abap = `
    DATA data TYPE xstring.
    DATA first TYPE xstring.
    DATA second TYPE string.
    SPLIT data AT data INTO first second IN BYTE MODE.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.contain(`target not byte like`);
  });

  it("split, byte mode, error, character like table row", () => {
    const abap = `
    DATA data TYPE xstring.
    DATA tab TYPE STANDARD TABLE OF string WITH EMPTY KEY.
    SPLIT data AT data INTO TABLE tab IN BYTE MODE.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.contain(`target not byte like`);
  });

  it("split, byte mode, error, character like source", () => {
    const abap = `
    DATA text TYPE string.
    DATA data TYPE xstring.
    DATA first TYPE xstring.
    DATA second TYPE xstring.
    SPLIT text AT data INTO first second IN BYTE MODE.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.contain(`source not byte like`);
  });

  it("split, byte mode, error, character like separator", () => {
    const abap = `
    DATA data TYPE xstring.
    DATA first TYPE xstring.
    DATA second TYPE xstring.
    SPLIT data AT ',' INTO first second IN BYTE MODE.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.contain(`source not byte like`);
  });

  it("split, character mode, error, byte like target", () => {
    const abap = `
    DATA text TYPE string.
    DATA first TYPE xstring.
    DATA second TYPE xstring.
    SPLIT text AT ',' INTO first second IN CHARACTER MODE.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.contain(`target not character like`);
  });

  it("double FOR loop, ok", () => {
    const abap = `
  TYPES type TYPE STANDARD TABLE OF string WITH EMPTY KEY.
  DATA tab TYPE type.
  DATA(result) = VALUE type( FOR part IN tab FOR line IN tab ( line ) ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, field name = OCCURS", () => {
    const abap = `
TYPES: BEGIN OF ty_letter,
         letter(1) TYPE c,
         occurs    TYPE i,
       END OF ty_letter.
DATA letter TYPE ty_letter.
letter-occurs = 1.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("GROUP BY, inline data", () => {
    const abap = `
DATA lt_eina TYPE STANDARD TABLE OF eina WITH DEFAULT KEY.
LOOP AT lt_eina INTO DATA(ls_eina_local)
    GROUP BY ( matnr = ls_eina_local-matnr )
    INTO DATA(ls_eina_group).
  WRITE ls_eina_group-matnr.
ENDLOOP.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("LOOP AT GROUP", () => {
    const abap = `
DATA lt_eina TYPE STANDARD TABLE OF eina WITH DEFAULT KEY.
LOOP AT lt_eina INTO DATA(ls_eina_local)
    GROUP BY ( matnr = ls_eina_local-matnr )
    INTO DATA(ls_eina_group).
  WRITE ls_eina_group-matnr.
  LOOP AT GROUP ls_eina_group INTO DATA(ls_eina).
    WRITE ls_eina-infnr.
  ENDLOOP.
ENDLOOP.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, calc with fs", () => {
    const abap = `
TYPES: BEGIN OF ty,
         fieldname TYPE i,
       END OF ty.
FIELD-SYMBOLS <fs> TYPE ty.
DATA: BEGIN OF int,
        field TYPE f,
      END OF int.
CONSTANTS gc TYPE string VALUE 'FIELDNAME'.

ASSIGN COMPONENT gc OF STRUCTURE <fs> TO FIELD-SYMBOL(<fv>).
DATA(lv) = int-field + <fv>.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, method call no spaces", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    TYPES ty TYPE c LENGTH 30.
    CLASS-METHODS call IMPORTING foo TYPE ty.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD call.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  lcl=>call('SDFSD').`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("REDUCE with LET used in FOR", () => {
    const abap = `
    DATA(text) = REDUCE string(
      LET txt_len = strlen( |dfsdfs| ) IN
      INIT foo = ||
      FOR i = 1 UNTIL i > txt_len
      NEXT foo = foo && |sdf| ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("numeric field name, ok", () => {
    const abap = `
TYPES: BEGIN OF ret__test,
         200 TYPE string,
       END OF ret__test.
DATA ret TYPE ret__test.
WRITE ret-200.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("CHANGING type simple vs structure", () => {
    const abap = `
CLASS lcl_test DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS test
      CHANGING
        cg_data TYPE simple.
ENDCLASS.
CLASS lcl_test IMPLEMENTATION.
  METHOD test.
    RETURN.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  DATA:
    BEGIN OF gs_data,
      key TYPE c LENGTH 1,
      val TYPE c LENGTH 10,
    END OF gs_data.
  lcl_test=>test( CHANGING cg_data = gs_data ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it.skip("Error, insert, types incompatible", () => {
    const abap = `
  DATA str TYPE string.
  DATA int_tab TYPE TABLE OF i.
  str = '20'.
  INSERT str INTO TABLE int_tab.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.contain(`Incompatible`);
  });

  it("MOVE-CORRESPONDING with internal tables not possible on 702", () => {
    const abap = `
DATA tab1 TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
DATA tab2 TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
MOVE-CORRESPONDING tab1 TO tab2.`;
    const issues = runProgram(abap, [], Release.v702);
    expect(issues[0]?.getMessage()).to.include("MOVE-CORRESPONDING with tables possible");
  });

  it("MOVE-CORRESPONDING with internal tables possible in open-abap", () => {
    const abap = `
DATA tab1 TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
DATA tab2 TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
MOVE-CORRESPONDING tab1 TO tab2.`;
    const issues = runProgram(abap, [], Release["open-abap"]);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("field symbol tokens is undefined", () => {
    const abap = `
DATA chain_tokens TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
DATA sfrom TYPE i.
APPEND LINES OF <tokens> FROM sfrom TO chain_tokens.`;
    const issues = runProgram(abap, [], Release.v702);
    expect(issues[0]?.getMessage()).to.include("tokens");
  });

  it("too few spaces, ok", () => {
    const abap = `
DATA lo_dest TYPE REF TO voided.
lo_dest->set('HELLO').`;
    const issues = runProgram(abap, [], Release.v702);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("error, field chain ends with dash", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS deserialize IMPORTING foo TYPE string.
    CONSTANTS: BEGIN OF mode,
                 bar TYPE string VALUE 'sdf',
               END OF mode.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD deserialize.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  lcl=>deserialize( lcl=>mode- ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.include("with dash");
  });

  it("error, field not part of structure", () => {
    const abap = `
    TYPES foo TYPE RANGE OF i.
    DATA(sdf) = VALUE foo( ( foobar = 2 ) ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.include("field foobar does not exist");
  });

  it("SORT, verify fields exists", () => {
    const abap = `
  TYPES: BEGIN OF initial_type,
             group       TYPE group,
             number      TYPE i,
             description TYPE string,
         END OF initial_type,
         itab_data_type TYPE STANDARD TABLE OF initial_type WITH  EMPTY KEY.
  DATA itab TYPE itab_data_type.
  SORT itab BY group asc number desc.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.include("not found in structure");
  });

  it("SORT, table with voided row, ok", () => {
    const abap = `
    DATA lt_dd07v TYPE TABLE OF dd07v.
    SORT lt_dd07v BY
    valpos ASCENDING
    ddlanguage ASCENDING.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("Double FOR loop with INDEX", () => {
    const abap = `
TYPES: BEGIN OF combined_data_type,
         colx TYPE string,
       END OF combined_data_type.
TYPES combined_data TYPE STANDARD TABLE OF combined_data_type WITH EMPTY KEY.
DATA alphas TYPE combined_data.
DATA(combined_data) = VALUE combined_data(
  FOR ls_alpha IN alphas INDEX INTO lv_index
  FOR ls_num IN alphas FROM lv_index TO lv_index
  LET ls_comb = VALUE combined_data_type( colx = |hello| )
  IN ( ls_comb ) ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("LOOP AT with STEP, LOOP AT t INTO w TO c STEP 1. not integral, error", () => {
    const abap = `
DATA t TYPE STANDARD TABLE OF i WITH EMPTY KEY.
DATA w TYPE i.
DATA c TYPE c LENGTH 3.
DATA p TYPE p LENGTH 4 DECIMALS 1.
DATA n TYPE n LENGTH 3.
TYPES: BEGIN OF ty_s,
         c TYPE c LENGTH 3,
       END OF ty_s.
DATA s TYPE ty_s.
FIELD-SYMBOLS <c> TYPE c.
LOOP AT t INTO w TO c STEP 1.
ENDLOOP.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.include("integral type");
  });

  it("LOOP AT with STEP, LOOP AT t INTO w FROM c STEP 1. not integral, error", () => {
    const abap = `
DATA t TYPE STANDARD TABLE OF i WITH EMPTY KEY.
DATA w TYPE i.
DATA c TYPE c LENGTH 3.
DATA p TYPE p LENGTH 4 DECIMALS 1.
DATA n TYPE n LENGTH 3.
TYPES: BEGIN OF ty_s,
         c TYPE c LENGTH 3,
       END OF ty_s.
DATA s TYPE ty_s.
FIELD-SYMBOLS <c> TYPE c.
LOOP AT t INTO w FROM c STEP 1.
ENDLOOP.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.include("integral type");
  });

  it("LOOP AT with STEP, LOOP AT t INTO w TO p STEP 1. not integral, error", () => {
    const abap = `
DATA t TYPE STANDARD TABLE OF i WITH EMPTY KEY.
DATA w TYPE i.
DATA c TYPE c LENGTH 3.
DATA p TYPE p LENGTH 4 DECIMALS 1.
DATA n TYPE n LENGTH 3.
TYPES: BEGIN OF ty_s,
         c TYPE c LENGTH 3,
       END OF ty_s.
DATA s TYPE ty_s.
FIELD-SYMBOLS <c> TYPE c.
LOOP AT t INTO w TO p STEP 1.
ENDLOOP.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.include("integral type");
  });

  it("LOOP AT with STEP, LOOP AT t INTO w STEP c. not integral, error", () => {
    const abap = `
DATA t TYPE STANDARD TABLE OF i WITH EMPTY KEY.
DATA w TYPE i.
DATA c TYPE c LENGTH 3.
DATA p TYPE p LENGTH 4 DECIMALS 1.
DATA n TYPE n LENGTH 3.
TYPES: BEGIN OF ty_s,
         c TYPE c LENGTH 3,
       END OF ty_s.
DATA s TYPE ty_s.
FIELD-SYMBOLS <c> TYPE c.
LOOP AT t INTO w STEP c.
ENDLOOP.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.include("integral type");
  });

  it("LOOP AT with STEP, LOOP AT t INTO w TO '3' STEP 1. not integral, error", () => {
    const abap = `
DATA t TYPE STANDARD TABLE OF i WITH EMPTY KEY.
DATA w TYPE i.
DATA c TYPE c LENGTH 3.
DATA p TYPE p LENGTH 4 DECIMALS 1.
DATA n TYPE n LENGTH 3.
TYPES: BEGIN OF ty_s,
         c TYPE c LENGTH 3,
       END OF ty_s.
DATA s TYPE ty_s.
FIELD-SYMBOLS <c> TYPE c.
LOOP AT t INTO w TO '3' STEP 1.
ENDLOOP.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.include("integral type");
  });

  it("LOOP AT with STEP, LOOP AT t INTO w TO n STEP 1. not integral, error", () => {
    const abap = `
DATA t TYPE STANDARD TABLE OF i WITH EMPTY KEY.
DATA w TYPE i.
DATA c TYPE c LENGTH 3.
DATA p TYPE p LENGTH 4 DECIMALS 1.
DATA n TYPE n LENGTH 3.
TYPES: BEGIN OF ty_s,
         c TYPE c LENGTH 3,
       END OF ty_s.
DATA s TYPE ty_s.
FIELD-SYMBOLS <c> TYPE c.
LOOP AT t INTO w TO n STEP 1.
ENDLOOP.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.include("integral type");
  });

  it("LOOP AT with STEP, LOOP AT t INTO w TO s-c STEP 1. not integral, error", () => {
    const abap = `
DATA t TYPE STANDARD TABLE OF i WITH EMPTY KEY.
DATA w TYPE i.
DATA c TYPE c LENGTH 3.
DATA p TYPE p LENGTH 4 DECIMALS 1.
DATA n TYPE n LENGTH 3.
TYPES: BEGIN OF ty_s,
         c TYPE c LENGTH 3,
       END OF ty_s.
DATA s TYPE ty_s.
FIELD-SYMBOLS <c> TYPE c.
LOOP AT t INTO w TO s-c STEP 1.
ENDLOOP.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.include("integral type");
  });

  it("LOOP AT with STEP, LOOP AT t INTO w TO <c> STEP 1. not integral, error", () => {
    const abap = `
DATA t TYPE STANDARD TABLE OF i WITH EMPTY KEY.
DATA w TYPE i.
DATA c TYPE c LENGTH 3.
DATA p TYPE p LENGTH 4 DECIMALS 1.
DATA n TYPE n LENGTH 3.
TYPES: BEGIN OF ty_s,
         c TYPE c LENGTH 3,
       END OF ty_s.
DATA s TYPE ty_s.
FIELD-SYMBOLS <c> TYPE c.
LOOP AT t INTO w TO <c> STEP 1.
ENDLOOP.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.include("integral type");
  });

  it("LOOP AT, FROM, TO and STEP, integral or expressions, ok", () => {
    const abap = `
DATA t TYPE STANDARD TABLE OF i WITH EMPTY KEY.
DATA w TYPE i.
DATA c TYPE c LENGTH 3.
DATA p TYPE p LENGTH 4 DECIMALS 1.
DATA n TYPE n LENGTH 3.
TYPES: BEGIN OF ty_s,
         c TYPE c LENGTH 3,
       END OF ty_s.
DATA s TYPE ty_s.
FIELD-SYMBOLS <c> TYPE c.
DATA i1 TYPE int1.
DATA i2 TYPE int2.
DATA i8 TYPE int8.
DATA tc TYPE STANDARD TABLE OF char3 WITH EMPTY KEY.
FIELD-SYMBOLS <g> TYPE any.
LOOP AT t INTO w TO c.
ENDLOOP.
LOOP AT t INTO w FROM c.
ENDLOOP.
LOOP AT t INTO w FROM 1 + 1 TO 3 STEP 1.
ENDLOOP.
LOOP AT t INTO w FROM i1 TO i8 STEP i2.
ENDLOOP.
LOOP AT t INTO w FROM w STEP -1.
ENDLOOP.
LOOP AT t INTO w STEP lines( t ).
ENDLOOP.
LOOP AT t INTO w TO c + 0 STEP 1.
ENDLOOP.
LOOP AT t INTO w TO CONV string( c ) STEP 1.
ENDLOOP.
LOOP AT t INTO w TO tc[ 1 ] STEP 1.
ENDLOOP.
LOOP AT t INTO w TO <g> STEP 1.
ENDLOOP.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("VALUE, LINES OF with STEP and USING KEY, ok", () => {
    const abap = `
TYPES: BEGIN OF ty_row,
         k TYPE c LENGTH 1,
         n TYPE i,
       END OF ty_row.
TYPES ty_tab TYPE STANDARD TABLE OF ty_row WITH EMPTY KEY WITH NON-UNIQUE SORTED KEY s COMPONENTS k.
DATA t TYPE ty_tab.
DATA u TYPE ty_tab.
u = VALUE #( ( LINES OF t STEP 2 ) ).
u = VALUE #( ( LINES OF t FROM 1 TO 5 STEP 2 ) ).
u = VALUE #( ( LINES OF t USING KEY s ) ).
u = VALUE #( ( LINES OF t FROM 1 TO 5 STEP 2 USING KEY s ) ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("VALUE, LINES OF, STEP with unknown variable, error", () => {
    const abap = `
TYPES: BEGIN OF ty_row,
         k TYPE c LENGTH 1,
         n TYPE i,
       END OF ty_row.
TYPES ty_tab TYPE STANDARD TABLE OF ty_row WITH EMPTY KEY WITH NON-UNIQUE SORTED KEY s COMPONENTS k.
DATA t TYPE ty_tab.
DATA u TYPE ty_tab.
u = VALUE #( ( LINES OF t STEP notfound ) ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.include("notfound");
  });

  it("FOR field symbol IN with INDEX INTO, ok", () => {
    const abap = `
TYPES: BEGIN OF ty_row,
         a TYPE c LENGTH 2,
         n TYPE i,
       END OF ty_row.
TYPES ty_tab TYPE STANDARD TABLE OF ty_row WITH EMPTY KEY.
DATA t TYPE ty_tab.
DATA u TYPE ty_tab.
u = VALUE #( FOR <a> IN t INDEX INTO i ( a = <a>-a n = i ) ).
DATA(r) = REDUCE i( INIT z = 0 FOR <b> IN t INDEX INTO j NEXT z = z + <b>-n * j ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("FOR IN, STEP, and USING KEY behind INDEX INTO, ok", () => {
    const abap = `
TYPES: BEGIN OF ty_row,
         k TYPE c LENGTH 1,
         n TYPE i,
       END OF ty_row.
TYPES ty_tab TYPE STANDARD TABLE OF ty_row WITH EMPTY KEY WITH NON-UNIQUE SORTED KEY s COMPONENTS k.
DATA t TYPE ty_tab.
DATA u TYPE ty_tab.
u = VALUE #( FOR a IN t STEP 2 ( a ) ).
u = VALUE #( FOR b IN t STEP -1 WHERE ( n > 1 ) ( b ) ).
u = VALUE #( FOR c IN t FROM 1 TO 5 STEP 2 ( c ) ).
u = VALUE #( FOR d IN t INDEX INTO i USING KEY s ( k = d-k n = i ) ).
u = VALUE #( FOR e IN t INDEX INTO j USING KEY s FROM 1 TO 5 WHERE ( n > 1 ) ( k = e-k n = j ) ).
DATA(r) = REDUCE i( INIT z = 0 FOR h IN t INDEX INTO m USING KEY s STEP 2 NEXT z = z + m ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("FOR IN, dynamic key, and FROM, TO or STEP in front of USING KEY or INDEX INTO, ok", () => {
    const abap = `
TYPES: BEGIN OF ty_row,
         k TYPE c LENGTH 1,
         n TYPE i,
       END OF ty_row.
TYPES ty_tab TYPE STANDARD TABLE OF ty_row WITH EMPTY KEY WITH NON-UNIQUE SORTED KEY s COMPONENTS k.
DATA t TYPE ty_tab.
DATA u TYPE ty_tab.
DATA name TYPE string.
u = VALUE #( FOR a IN t USING KEY (name) ( a ) ).
u = VALUE #( FOR b IN t INDEX INTO i USING KEY (name) ( k = b-k n = i ) ).
u = VALUE #( FOR c IN t FROM 1 USING KEY s ( c ) ).
u = VALUE #( FOR d IN t STEP 2 INDEX INTO j ( k = d-k n = j ) ).
u = VALUE #( FOR e IN t FROM 1 INDEX INTO m ( k = e-k n = m ) ).
u = VALUE #( FOR f IN t TO 2 USING KEY (name) FROM 1 INDEX INTO o STEP 1 WHERE ( k = 'a' ) ( k = f-k n = o ) ).
DATA(r) = REDUCE i( INIT z = 0 FOR g IN t FROM 1 INDEX INTO p NEXT z = z + p ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("FOR IN, dynamic key with unknown variable, error", () => {
    const abap = `
TYPES: BEGIN OF ty_row,
         k TYPE c LENGTH 1,
         n TYPE i,
       END OF ty_row.
TYPES ty_tab TYPE STANDARD TABLE OF ty_row WITH EMPTY KEY WITH NON-UNIQUE SORTED KEY s COMPONENTS k.
DATA t TYPE ty_tab.
DATA u TYPE ty_tab.
u = VALUE #( FOR a IN t USING KEY (notfound) ( a ) ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.include("notfound");
  });

  it("FOR IN, INDEX INTO twice, error", () => {
    const abap = `
TYPES: BEGIN OF ty_row,
         k TYPE c LENGTH 1,
         n TYPE i,
       END OF ty_row.
TYPES ty_tab TYPE STANDARD TABLE OF ty_row WITH EMPTY KEY WITH NON-UNIQUE SORTED KEY s COMPONENTS k.
DATA t TYPE ty_tab.
DATA u TYPE ty_tab.
u = VALUE #( FOR a IN t INDEX INTO i FROM 1 INDEX INTO j ( k = a-k n = i ) ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.include("twice");
  });

  it("FOR IN, USING KEY twice, error", () => {
    const abap = `
TYPES: BEGIN OF ty_row,
         k TYPE c LENGTH 1,
         n TYPE i,
       END OF ty_row.
TYPES ty_tab TYPE STANDARD TABLE OF ty_row WITH EMPTY KEY WITH NON-UNIQUE SORTED KEY s COMPONENTS k.
DATA t TYPE ty_tab.
DATA u TYPE ty_tab.
u = VALUE #( FOR a IN t USING KEY s FROM 1 USING KEY s ( a ) ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.include("twice");
  });

  it("FOR IN, STEP with unknown variable, error", () => {
    const abap = `
TYPES: BEGIN OF ty_row,
         k TYPE c LENGTH 1,
         n TYPE i,
       END OF ty_row.
TYPES ty_tab TYPE STANDARD TABLE OF ty_row WITH EMPTY KEY WITH NON-UNIQUE SORTED KEY s COMPONENTS k.
DATA t TYPE ty_tab.
DATA u TYPE ty_tab.
u = VALUE #( FOR a IN t STEP notfound ( a ) ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.include("notfound");
  });

  it("LOOP GROUP BY INTO DATA", () => {
    const abap = `
TYPES: BEGIN OF initial_numbers_type,
         group  TYPE group,
         number TYPE i,
       END OF initial_numbers_type.
DATA initial_numbers TYPE STANDARD TABLE OF initial_numbers_type WITH DEFAULT KEY.
APPEND INITIAL LINE TO initial_numbers.
LOOP AT initial_numbers INTO DATA(number)
                        GROUP BY number-group
                        INTO DATA(groups).
  LOOP AT GROUP groups INTO DATA(group).
    WRITE / group-group.
  ENDLOOP.
ENDLOOP.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("LOOP GROUP BY ASSIGNING fs", () => {
    const abap = `
TYPES: BEGIN OF initial_numbers_type,
         group  TYPE group,
         number TYPE i,
       END OF initial_numbers_type.
DATA initial_numbers TYPE STANDARD TABLE OF initial_numbers_type WITH DEFAULT KEY.
APPEND INITIAL LINE TO initial_numbers.
LOOP AT initial_numbers ASSIGNING FIELD-SYMBOL(<number>)
                        GROUP BY <number>-group
                        ASSIGNING FIELD-SYMBOL(<groups>).
  LOOP AT GROUP <groups> ASSIGNING FIELD-SYMBOL(<group>).
    WRITE / <group>-group.
  ENDLOOP.
ENDLOOP.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("INSERT REFERENCE INTO inline definition", () => {
    const abap = `
TYPES: BEGIN OF aggregated_data_type,
         count TYPE i,
       END OF aggregated_data_type.
DATA aggregated_data TYPE STANDARD TABLE OF aggregated_data_type WITH DEFAULT KEY.
DATA row LIKE LINE OF aggregated_data.
INSERT row INTO TABLE aggregated_data REFERENCE INTO DATA(aggregated_data_row).
CLEAR aggregated_data_row.
WRITE aggregated_data_row->count.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("REDUCE FOR GROUPS", () => {
    const abap = `
TYPES: BEGIN OF aggregated_data_type,
         group TYPE i,
       END OF aggregated_data_type.
TYPES aggregated_data TYPE STANDARD TABLE OF aggregated_data_type WITH DEFAULT KEY.
DATA aggregated_data TYPE aggregated_data.
DATA initial_numbers TYPE aggregated_data.
aggregated_data = REDUCE aggregated_data(
  INIT aggregated = VALUE aggregated_data( )
       data = VALUE aggregated_data_type( )
  FOR GROUPS group_key OF wa IN initial_numbers
    GROUP BY wa-group ASCENDING
  NEXT data = VALUE #( group = group_key )
       aggregated = VALUE #( BASE aggregated ( data ) ) ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("DESCRIBE, COMPONENTS inline", () => {
    const abap = `
DATA lv_foo TYPE c LENGTH 1.
DESCRIBE FIELD lv_foo TYPE DATA(lv_type) COMPONENTS DATA(lv_components).
WRITE lv_type.
WRITE lv_components.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("REDUCE identical names, ok", () => {
    const abap = `
DATA tab TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
APPEND 2 TO tab.
WRITE / REDUCE i( INIT s = 0 FOR g IN tab NEXT s = s + g ).
WRITE / REDUCE i( INIT s = 0 FOR g IN tab NEXT s = s + g ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("inline, IN GROUP", () => {
    const abap = `
TYPES: BEGIN OF ty,
         group TYPE i,
       END OF ty.
DATA initial_numbers TYPE STANDARD TABLE OF ty WITH DEFAULT KEY.
LOOP AT initial_numbers INTO DATA(g) GROUP BY g-group .
  DATA(group_count) = REDUCE #( INIT i = 0 FOR c IN GROUP g NEXT i = i + 1 ).
ENDLOOP.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("GET REFERENCE OF fs INTO inline", () => {
    const abap = `
DATA nested_data TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
ASSIGN nested_data[ 1 ] TO FIELD-SYMBOL(<temp1>).
GET REFERENCE OF <temp1> INTO DATA(nested_artist).
CLEAR nested_artist.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("FOR GROUPS + IN GROUP", () => {
    const abap = `
TYPES: BEGIN OF ty,
         group TYPE i,
         count TYPE i,
       END OF ty.
DATA initial_numbers TYPE STANDARD TABLE OF ty WITH DEFAULT KEY.
DATA aggregated_data TYPE STANDARD TABLE OF ty WITH DEFAULT KEY.

aggregated_data = VALUE #(
  FOR GROUPS grp OF rec IN initial_numbers
  GROUP BY ( group = rec-group cnt = GROUP SIZE )
  LET res = REDUCE ty(
    INIT tmp = VALUE ty( )
    FOR rec2 IN GROUP grp
    NEXT tmp = VALUE #( ) ) IN
  ( group = 2
  count = 2 ) ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("RENAMING WITH SUFFIX", () => {
    const abap = `
TYPES: BEGIN OF ty,
         field1 TYPE c LENGTH 2,
       END OF ty.

TYPES BEGIN OF cul.
INCLUDE TYPE ty AS foo1 RENAMING WITH SUFFIX _s1.
INCLUDE TYPE ty AS foo2 RENAMING WITH SUFFIX _s2.
TYPES END OF cul.

DATA foo TYPE cul.

WRITE foo-field1_s1.
WRITE foo-foo1-field1.
WRITE foo-field1_s2.
WRITE foo-foo2-field1.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("CALLed METHOD not existing, expect error", () => {
    const abap = `
INTERFACE lif.
  METHODS foo.
ENDINTERFACE.

CLASS lcl DEFINITION.
  PUBLIC SECTION.
    INTERFACES lif.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD lif~foo.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  DATA lo TYPE REF TO lif.
  CREATE OBJECT lo TYPE lcl.
  CALL METHOD lo->not_exists.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.not.equal(undefined);
    expect(issues[0]?.getMessage().toUpperCase()).to.include("NOT_EXISTS");
  });

  it("Short LOOP syntax, no header, issue error", () => {
    const abap = `
DATA users TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
LOOP AT users.
ENDLOOP.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.not.equal(undefined);
    expect(issues[0]?.getMessage()).to.include("no header line");
  });

  it("Short LOOP syntax, ok", () => {
    const abap = `
DATA users TYPE i OCCURS 0 WITH HEADER LINE.
LOOP AT users.
ENDLOOP.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("something with something tables references and stuff", () => {
// note: "APPEND binding" appends to the header, and the reference of the new row is INTO
    const abap = `
DATA binding TYPE i OCCURS 0 WITH HEADER LINE.
TYPES: BEGIN OF ty_attr,
         binding LIKE REF TO binding,
       END OF   ty_attr.
TYPES ty_t_attr TYPE STANDARD TABLE OF ty_attr WITH DEFAULT KEY.
DATA it_attr TYPE ty_t_attr.
DATA wa LIKE LINE OF it_attr.
APPEND binding REFERENCE INTO wa-binding.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("READ Entities, inline definitions", () => {
    const abap = `
    DATA keys TYPE voided.

    READ ENTITIES OF /foo/bar IN LOCAL MODE
      ENTITY ent
      FIELDS ( fieldname )
      WITH CORRESPONDING #( keys )
      RESULT DATA(lt_dat)
      FAILED DATA(lt_failed).

    CHECK lt_failed IS INITIAL.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("GET PERMISSIONS, inline definitions", () => {
    const abap = `
    DATA permission_request TYPE voided.

    GET PERMISSIONS ONLY GLOBAL AUTHORIZATION ENTITY ent
      REQUEST permission_request
      RESULT DATA(permission_result)
      FAILED DATA(failed_permission_result)
      REPORTED DATA(reported_permission_result).

    IF permission_result-global-%field-PackageName = 'X'
        OR failed_permission_result IS NOT INITIAL
        OR reported_permission_result IS NOT INITIAL.
    ENDIF.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("GET PERMISSIONS, ONLY INSTANCE FEATURES and OPERATIONS, inline FINAL", () => {
    const abap = `
    DATA request TYPE STRUCTURE FOR PERMISSIONS REQUEST zdemo_root\\\\root.
    DATA perm_tab TYPE voided.

    GET PERMISSIONS ONLY INSTANCE FEATURES ENTITY zdemo_root\\\\root
      FROM VALUE #( ( %key-key_field = 1 ) )
      REQUEST request
      RESULT FINAL(result)
      FAILED FINAL(failed)
      REPORTED FINAL(reported).

    GET PERMISSIONS ONLY INSTANCE FEATURES OPERATIONS perm_tab
      FAILED FINAL(failed_dyn)
      REPORTED FINAL(reported_dyn).

    IF result-instances IS INITIAL
        OR failed IS NOT INITIAL
        OR reported IS NOT INITIAL
        OR failed_dyn IS NOT INITIAL
        OR reported_dyn IS NOT INITIAL.
    ENDIF.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("LOOP at deference ref to data", () => {
// note: this doesnt work in low versions, must be 754+
    const abap = `
    TYPES: BEGIN OF ty_foo,
             data  TYPE REF TO data,
           END OF ty_foo.
    TYPES ty_foo_tt TYPE STANDARD TABLE OF ty_foo WITH EMPTY KEY.
    DATA lt_result TYPE ty_foo_tt.
    LOOP AT lt_result ASSIGNING FIELD-SYMBOL(<fs1>).
      LOOP AT <fs1>-data->* ASSIGNING FIELD-SYMBOL(<fs2>).
      ENDLOOP.
    ENDLOOP.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("super call without super class", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS constructor.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD constructor.
    super->constructor( ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("MODIFY internal table", () => {
    const abap = `
DATA ztab TYPE STANDARD TABLE OF i.
DATA row LIKE LINE OF ztab.
MODIFY ztab FROM row.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("FILTER, infer", () => {
    const abap = `
TYPES: BEGIN OF ty,
         field1 TYPE i,
       END OF ty.
DATA lt_tab TYPE SORTED TABLE OF ty WITH UNIQUE KEY field1.
LOOP AT FILTER #( lt_tab WHERE field1 = 2 ) INTO DATA(ls_row).
ENDLOOP.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("clear voided data reference", () => {
    const abap = `
DATA r TYPE REF TO t100.
CLEAR r->*.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("error, dereference on non-data-reference", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    DATA obj TYPE REF TO lcl.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
ENDCLASS.
DATA o TYPE REF TO lcl.
WRITE o->*.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.include("Not a data reference");
  });

  it("table expression with TABLE KEY", () => {
    const abap = `
TYPES: BEGIN OF ty, k TYPE c LENGTH 3, n TYPE i, END OF ty.
DATA tab TYPE SORTED TABLE OF ty WITH NON-UNIQUE KEY k.
DATA idx TYPE i.
IF line_exists( tab[ TABLE KEY primary_key k = 'b' ] ).
ENDIF.
idx = line_index( tab[ TABLE KEY primary_key COMPONENTS k = 'b' n = 2 ] ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("loop USING KEY primary_key", () => {
    const abap = `
DATA tab TYPE SORTED TABLE OF i WITH UNIQUE KEY table_line.
LOOP AT tab INTO DATA(row) USING KEY primary_key.
ENDLOOP.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("loop USING KEY primary_key WHERE, sorted table", () => {
    const abap = `
TYPES: BEGIN OF ty, a TYPE i, b TYPE i, END OF ty.
DATA tab TYPE SORTED TABLE OF ty WITH NON-UNIQUE KEY a
         WITH NON-UNIQUE SORTED KEY sec COMPONENTS b.
LOOP AT tab INTO DATA(row) USING KEY primary_key WHERE a = 1.
ENDLOOP.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("loop USING KEY primary_key WHERE, standard table, field symbol", () => {
    const abap = `
TYPES: BEGIN OF ty, a TYPE i, b TYPE i, END OF ty.
DATA tab TYPE STANDARD TABLE OF ty WITH EMPTY KEY.
LOOP AT tab ASSIGNING FIELD-SYMBOL(<row>) USING KEY primary_key WHERE a = 1.
ENDLOOP.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("loop USING KEY with WHERE, alias of the primary key", () => {
    const abap = `
TYPES: BEGIN OF ty, a TYPE i, b TYPE i, END OF ty.
DATA tab TYPE SORTED TABLE OF ty WITH UNIQUE KEY primary_key ALIAS by_a COMPONENTS a.
LOOP AT tab INTO DATA(row) USING KEY by_a WHERE a = 1.
ENDLOOP.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("loop USING KEY with WHERE, alias of the primary key, other name", () => {
    const abap = `
TYPES: BEGIN OF ty, a TYPE i, b TYPE i, END OF ty.
DATA tab TYPE SORTED TABLE OF ty WITH UNIQUE KEY primary_key ALIAS by_a COMPONENTS a.
LOOP AT tab INTO DATA(row) USING KEY by_b WHERE a = 1.
ENDLOOP.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal("Key by_b not found in table type");
  });

  it("loop USING KEY with WHERE, a key the table does not have", () => {
    const abap = `
TYPES: BEGIN OF ty, a TYPE i, b TYPE i, END OF ty.
DATA tab TYPE SORTED TABLE OF ty WITH NON-UNIQUE KEY a.
LOOP AT tab INTO DATA(row) USING KEY nope WHERE a = 1.
ENDLOOP.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal("Key nope not found in table type");
  });

  it("classic delete FROM database table", () => {
    const abap = `
DATA row TYPE zrst.
DELETE zrst FROM row.`;
    const xml = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_TABL" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD02V>
    <TABNAME>ZRST</TABNAME>
    <DDLANGUAGE>E</DDLANGUAGE>
    <TABCLASS>TRANSP</TABCLASS>
    <CLIDEP>X</CLIDEP>
    <DDTEXT>sdf</DDTEXT>
    <CONTFLAG>A</CONTFLAG>
    <EXCLASS>1</EXCLASS>
   </DD02V>
   <DD09L>
    <TABNAME>ZRST</TABNAME>
    <AS4LOCAL>A</AS4LOCAL>
    <TABKAT>0</TABKAT>
    <TABART>APPL0</TABART>
    <BUFALLOW>N</BUFALLOW>
   </DD09L>
   <DD03P_TABLE>
    <DD03P>
     <FIELDNAME>MANDT</FIELDNAME>
     <KEYFLAG>X</KEYFLAG>
     <ROLLNAME>MANDT</ROLLNAME>
     <ADMINFIELD>0</ADMINFIELD>
     <NOTNULL>X</NOTNULL>
     <COMPTYPE>E</COMPTYPE>
    </DD03P>
    <DD03P>
     <FIELDNAME>FOO</FIELDNAME>
     <KEYFLAG>X</KEYFLAG>
     <ROLLNAME>CHAR1</ROLLNAME>
     <ADMINFIELD>0</ADMINFIELD>
     <NOTNULL>X</NOTNULL>
     <COMPTYPE>E</COMPTYPE>
    </DD03P>
    <DD03P>
     <FIELDNAME>BAR</FIELDNAME>
     <ROLLNAME>CHAR1</ROLLNAME>
     <ADMINFIELD>0</ADMINFIELD>
     <COMPTYPE>E</COMPTYPE>
    </DD03P>
   </DD03P_TABLE>
  </asx:values>
 </asx:abap>
</abapGit>`;
    const issues = runMulti([
      {filename: "zrst.tabl.xml", contents: xml},
      {filename: "zdelete.prog.abap", contents: abap}]);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it.skip("accessing me is not possible in static methods", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS bar.
    CLASS-DATA foo TYPE i.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD bar.
    me->foo = 2.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.contain("me");
  });

  it("ok", () => {
    const abap = `
CLASS abstractfile DEFINITION.
ENDCLASS.
CLASS abstractfile IMPLEMENTATION.
ENDCLASS.
CLASS memoryfile DEFINITION INHERITING FROM abstractfile.
ENDCLASS.
CLASS memoryfile IMPLEMENTATION.
ENDCLASS.

START-OF-SELECTION.
  NEW memoryfile( ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it(".INCLU void type in TABL", () => {
    const abap = `
REPORT zfoo.

DATA foo TYPE zfoozz.
CLEAR foo-lowzz.`;
    const xml = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_TABL" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD02V>
    <TABNAME>ZFOOZZ</TABNAME>
    <DDLANGUAGE>E</DDLANGUAGE>
    <TABCLASS>INTTAB</TABCLASS>
    <LANGDEP>X</LANGDEP>
    <DDTEXT>sdf</DDTEXT>
    <EXCLASS>1</EXCLASS>
   </DD02V>
   <DD03P_TABLE>
    <DD03P>
     <FIELDNAME>FIELD1</FIELDNAME>
     <ADMINFIELD>0</ADMINFIELD>
     <INTTYPE>g</INTTYPE>
     <INTLEN>000008</INTLEN>
     <DATATYPE>STRG</DATATYPE>
     <MASK>  STRG</MASK>
    </DD03P>
    <DD03P>
     <FIELDNAME>.INCLU-ZZ</FIELDNAME>
     <ADMINFIELD>0</ADMINFIELD>
     <PRECFIELD>RSDSSELOPT</PRECFIELD>
     <MASK>      S</MASK>
     <DDTEXT>Structure of generic SELECT-OPTION for (dynamic selections)</DDTEXT>
     <COMPTYPE>S</COMPTYPE>
    </DD03P>
   </DD03P_TABLE>
  </asx:values>
 </asx:abap>
</abapGit>`;
    const issues = runMulti([
      {filename: "zfoozz.tabl.xml", contents: xml},
      {filename: "zfoo.prog.abap", contents: abap}]);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("offset with class constant", () => {
    const abap = `
CLASS lcl_constant DEFINITION.
  PUBLIC SECTION.
    CONSTANTS c_header_length TYPE i VALUE 28.
ENDCLASS.

DATA:
  lv_telegram TYPE string VALUE 'ABCDEFGHIJ',
  lv_telegram2 TYPE string.

MOVE lv_telegram+0(lcl_constant=>c_header_length) TO lv_telegram2.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("LOOP into data reference into", () => {
    const abap = `
TYPES: BEGIN OF ty_pil,
         pid  TYPE i,
         lbay TYPE i,
       END OF ty_pil.
DATA lt_pil TYPE TABLE OF ty_pil.
LOOP AT lt_pil INTO DATA(ls_pil) GROUP BY ( pid = ls_pil-pid ) ASCENDING REFERENCE INTO DATA(ls_pil2_ref).
  WRITE 'Hello World'.
ENDLOOP.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("GET bit inline", () => {
    const abap = `
DATA lv_source_hex TYPE xstring.
DATA lv_source TYPE char16.
GET BIT sy-index OF lv_source_hex INTO DATA(lv_res).
lv_source = lv_source && lv_res.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("PREFERRED PARAMETER is optional", () => {
    const abap = `
CLASS lcl_tele_mapping DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS replaceit
      IMPORTING
        iv_new    TYPE i OPTIONAL
        iv_string TYPE string
          PREFERRED PARAMETER iv_string.
ENDCLASS.

CLASS lcl_tele_mapping IMPLEMENTATION.
  METHOD replaceit.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  lcl_tele_mapping=>replaceit( iv_new = 2 ).
  lcl_tele_mapping=>replaceit( 'A' ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("CALL METHOD, foobar voided, ok", () => {
    const abap = `
INTERFACE if_srv.
  METHODS update_batch.
  METHODS update_line.
ENDINTERFACE.

CLASS cl_srv_batch DEFINITION.
  PUBLIC SECTION.
    INTERFACES if_srv.
    ALIASES update_batch FOR if_srv~update_batch.
    ALIASES update_line FOR if_srv~update_line.

  PROTECTED SECTION.
    DATA foobar TYPE REF TO voided.
ENDCLASS.

CLASS cl_srv_batch IMPLEMENTATION.
  METHOD update_batch.
  ENDMETHOD.

  METHOD update_line.
    CALL METHOD me->foobar->update_batch
      EXPORTING
        iv_docid = 2.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("CALL METHOD, simple, ok", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS foo.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD foo.
    CALL METHOD foo.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("object is a predefined type, CAST", () => {
    const abap = `
DATA io_app TYPE REF TO object.
io_app = CAST object( io_app ).`;
    const issues = runProgram(abap, [], undefined, ".");
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("VALUE LET tab", () => {
    const abap = `
TYPES: BEGIN OF ty_row,
         name TYPE string,
       END OF ty_row.
TYPES ty_tab TYPE STANDARD TABLE OF ty_row WITH EMPTY KEY.
DATA val TYPE ty_tab.
DATA(sdf) = VALUE ty_tab(
  LET tab = val IN
  FOR row IN tab
  ( name = to_upper( row-name ) ) ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("parameter name too long", () => {
    const abap = `
PARAMETERS p_helloworld TYPE i.`;
    const issues = runProgram(abap);
    const message = issues[0]?.getMessage();
    expect(message).to.not.equal(undefined);
    expect(message).to.contain("p_helloworld");
  });

  it("casting data references", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    TYPES: BEGIN OF ty,
             field TYPE string,
           END OF ty.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
ENDCLASS.

START-OF-SELECTION.
  TYPES foo TYPE REF TO lcl=>ty.
  DATA lr_data TYPE REF TO foo.
  DATA(lr_cont) = CAST lcl=>ty( lr_data->* ).
  WRITE lr_cont->field.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("LOOP, ok", () => {
    const abap = `
TYPES: BEGIN OF ty,
         obj_type TYPE string,
       END OF ty.
DATA lt_objects TYPE STANDARD TABLE OF ty WITH DEFAULT KEY.
DATA lr_object TYPE REF TO ty.
LOOP AT lt_objects REFERENCE INTO lr_object WHERE obj_type IS INITIAL.
ENDLOOP.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, standard with secondary unique keys", () => {
    const abap = `
TYPES: BEGIN OF ty_overwrite,
         obj_type TYPE string,
         obj_name TYPE string,
       END OF ty_overwrite.
TYPES ty_overwrite_tt TYPE STANDARD TABLE OF ty_overwrite WITH DEFAULT KEY
  WITH UNIQUE HASHED KEY object_type_and_name COMPONENTS obj_type obj_name.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, standard with secondary unique keys", () => {
    const abap = `
  TYPES:
    BEGIN OF ty_mapping_field,
      abap TYPE string,
      json TYPE string,
    END OF ty_mapping_field,
    ty_mapping_fields TYPE STANDARD TABLE OF ty_mapping_field
      WITH UNIQUE SORTED KEY abap COMPONENTS abap
      WITH UNIQUE SORTED KEY json COMPONENTS json.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("Check fields in LOOP condition", () => {
    const abap = `
TYPES: BEGIN OF ty,
         foo TYPE string,
       END OF ty.
DATA tab TYPE STANDARD TABLE OF ty WITH DEFAULT KEY.
LOOP AT tab INTO DATA(sdfsd) WHERE blah = 'SYS'.
ENDLOOP.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.contain("blah");
  });

  it("Error, standard with unique key", () => {
    const abap = `
TYPES: BEGIN OF ty_row,
         i TYPE i,
         s TYPE string,
       END OF ty_row.
DATA itab TYPE STANDARD TABLE OF ty_row WITH UNIQUE KEY i.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.contain("STANDARD tables cannot have UNIQUE key");
  });

  it("Error, hashed with non-unique key, #3218", () => {
    const abap = `
TYPES: BEGIN OF ty,
         field TYPE c LENGTH 3,
       END OF ty.
DATA tab TYPE HASHED TABLE OF ty WITH NON-UNIQUE KEY field.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.contain("HASHED tables cannot have NON-UNIQUE key");
  });

  it("Error, hashed with non-unique key named primary_key, #3218", () => {
    const abap = `
TYPES: BEGIN OF ty,
         field TYPE c LENGTH 3,
       END OF ty.
TYPES ty_tab TYPE HASHED TABLE OF ty WITH NON-UNIQUE KEY primary_key COMPONENTS field.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.contain("HASHED tables cannot have NON-UNIQUE key");
  });

  it("Ok, hashed with unique key, generic hashed key and non-unique sorted secondary key, #3218", () => {
    const abap = `
TYPES: BEGIN OF ty,
         field TYPE c LENGTH 3,
         other TYPE i,
       END OF ty.
TYPES ty_generic TYPE HASHED TABLE OF ty WITH KEY field.
DATA tab1 TYPE HASHED TABLE OF ty WITH UNIQUE KEY field.
DATA tab2 TYPE HASHED TABLE OF ty WITH UNIQUE KEY field WITH NON-UNIQUE SORTED KEY sec COMPONENTS other.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(0);
  });

  it("Error, sorted with unique empty key, #3924", () => {
    const abap = `
TYPES: BEGIN OF ty,
         foo TYPE i,
       END OF ty.
TYPES ty_timestamps_tt TYPE SORTED TABLE OF ty WITH UNIQUE EMPTY KEY.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.contain("EMPTY KEY cannot be UNIQUE");
  });

  it("Ok, standard with empty key, #3924", () => {
    const abap = `
TYPES: BEGIN OF ty,
         foo TYPE i,
       END OF ty.
TYPES ty_tab TYPE STANDARD TABLE OF ty WITH EMPTY KEY.
DATA tab TYPE STANDARD TABLE OF ty WITH EMPTY KEY.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(0);
  });

  it("Error, field does not exist", () => {
    const abap = `
INTERFACE lif.
  DATA foo TYPE string.
ENDINTERFACE.

START-OF-SELECTION.
  DATA tab TYPE STANDARD TABLE OF REF TO lif WITH DEFAULT KEY.
  READ TABLE tab WITH KEY table_line->wrong = 'bar' TRANSPORTING NO FIELDS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.contain("wrong");
  });

  it("ok, read table data reference", () => {
    const abap = `
TYPES: BEGIN OF foo,
         field TYPE i,
       END OF foo.
DATA tab TYPE STANDARD TABLE OF REF TO foo WITH DEFAULT KEY.
READ TABLE tab WITH KEY table_line->field = 2 TRANSPORTING NO FIELDS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, read table data reference, dereference", () => {
    const abap = `
DATA tab TYPE STANDARD TABLE OF REF TO i WITH DEFAULT KEY.
READ TABLE tab WITH KEY table_line->* = 2 TRANSPORTING NO FIELDS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, VALUE FOR WHERE with dereference reference, no exponential backtracking", () => {
    const abap = `
DATA tab TYPE STANDARD TABLE OF REF TO i WITH DEFAULT KEY.
DATA res TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
DATA r TYPE REF TO i.
res = VALUE #( for a in tab where ( table_line->* = r->* ) ( a->* ) ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, read table via alias field", () => {
    const abap = `
INTERFACE top.
  DATA bar TYPE string.
ENDINTERFACE.

INTERFACE lif.
  INTERFACES top.
  ALIASES name FOR top~bar.
ENDINTERFACE.

DATA tab TYPE STANDARD TABLE OF REF TO lif WITH DEFAULT KEY.

READ TABLE tab WITH KEY table_line->name = 'sdf' TRANSPORTING NO FIELDS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ambigious statement, DELETE FROM standard database table", () => {
    const abap = `
DATA ls_foo TYPE foo.
DELETE foo FROM ls_foo.`;
    const issues = runProgram(abap, [], undefined, undefined, undefined, ["foo"]);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, delete internal", () => {
    const abap = `
INTERFACE lif.
  DATA data TYPE string.
ENDINTERFACE.
DATA tab TYPE STANDARD TABLE OF REF TO lif WITH EMPTY KEY.
DELETE tab WHERE table_line->data <> 'true'.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("error, delete internal", () => {
    const abap = `
INTERFACE lif.
  DATA data TYPE string.
ENDINTERFACE.
DATA tab TYPE STANDARD TABLE OF REF TO lif WITH EMPTY KEY.
DELETE tab WHERE table_line->wrong <> 'true'.`;
    const issues = runProgram(abap);
    expect(issues[0].getMessage()).to.contain("wrong");
  });

  it("submatches", () => {
    const abap = `
DATA abap_doc_string TYPE string.
DATA foo TYPE string.
FIND FIRST OCCURRENCE OF REGEX 'sdfsdf' IN abap_doc_string RESULTS DATA(content_encoding_occurrences).
DATA(match) = content_encoding_occurrences-submatches.
IF lines( match ) >= 1.
  DATA(first_match) = match[ 1 ].
  foo = abap_doc_string+first_match-offset(first_match-length).
ENDIF.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("FS tables, ok", () => {
    const abap = `
DATA lt_tables TYPE STANDARD TABLE OF string.
FIELD-SYMBOLS <f1> TYPE HASHED TABLE.
FIELD-SYMBOLS <f2> TYPE STANDARD TABLE.
FIELD-SYMBOLS <f3> TYPE ANY TABLE.
FIELD-SYMBOLS <f4> TYPE INDEX TABLE.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("DATA hashed table key not defined, expect error", () => {
    const abap = `DATA lt_tables TYPE HASHED TABLE OF string.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.contain("generic");
  });

  it("DATA type any, expect error", () => {
    const abap = `DATA lt_tables TYPE any.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.contain("generic");
  });

  it("ok, not generic", () => {
    const abap = `DATA table TYPE SORTED TABLE OF i WITH NON-UNIQUE DEFAULT KEY.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, not generic, primary_key", () => {
    const abap = `
types: BEGIN OF TY_TOKEN_ST,
         api_name type string,
         token type string,
       END OF ty_token_st.
types ty_token_tt type hashed TABLE OF ty_token_st with UNIQUE key primary_key components api_name.
data MT_TOKEN type TY_TOKEN_TT.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("key component named VALUE should parse and resolve", () => {
    const abap = `
TYPES: BEGIN OF ty_content,
         type  TYPE c LENGTH 12,
         value TYPE c LENGTH 12,
       END OF ty_content.
TYPES ty_contents TYPE SORTED TABLE OF ty_content WITH UNIQUE KEY type value.
DATA lt TYPE ty_contents.
LOOP AT lt INTO DATA(ls).
ENDLOOP.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("CALL not found function module in cloud, should give error", () => {
    const abap = `CALL FUNCTION 'NOT_RELEASED'.`;
    const issues = runProgram(abap, [], Release.Newest, undefined, LanguageVersion.Cloud);
    expect(issues[0]?.getMessage()).to.contain("found");
  });

  it("CALL not found function module in cloud destination, ok", () => {
    const abap = `CALL FUNCTION 'NOT_RELEASED' DESTINATION 'SDF'.`;
    const issues = runProgram(abap, [], Release.Newest, undefined, LanguageVersion.Cloud);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("CREATE OBJECT, ref to interface", () => {
    const abap = `
INTERFACE lif.
ENDINTERFACE.
DATA foo TYPE REF TO lif.
CREATE OBJECT foo.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.contain("Interface reference, cannot be instantiated");
  });

  it("CALL not found class in cloud, should give error", () => {
    const abap = `CALL METHOD ('CL_NOT_RELEASED')=>foobar.`;
    const issues = runProgram(abap, [], Release.Newest, undefined, LanguageVersion.Cloud);
    expect(issues[0]?.getMessage()).to.contain("not found");
  });

  it("CALL not found class in cloud, ok", () => {
    const abap = `
    DATA lv_name TYPE string.
    lv_name = 'CL_NOT_RELEASED'.
    CALL METHOD (lv_name)=>foobar.`;
    const issues = runProgram(abap, [], Release.Newest, undefined, LanguageVersion.Cloud);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("CREATE OBJECT, dynamic type, ok", () => {
    const abap = `
INTERFACE lif.
ENDINTERFACE.
DATA li_auth TYPE REF TO lif.
CREATE OBJECT li_auth TYPE ('ZCL_ABAPGIT_AUTH_EXIT').`;
    const issues = runProgram(abap, [], Release.Newest, undefined, LanguageVersion.Cloud);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("call method, incompatible types of characters, non named import", () => {
    const abap = `
TYPES ty_char20 TYPE c LENGTH 20.
TYPES ty_char30 TYPE c LENGTH 30.

CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS foo IMPORTING var TYPE ty_char20.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD foo.
    DATA input TYPE ty_char30.
    foo( input ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap, [], Release.Newest, undefined, LanguageVersion.Cloud);
    expect(issues[0]?.getMessage()).to.contain("not compatible");
  });

  it("call method, incompatible types of characters, named import", () => {
    const abap = `
TYPES ty_char20 TYPE c LENGTH 20.
TYPES ty_char30 TYPE c LENGTH 30.

CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS foo IMPORTING var TYPE ty_char20.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD foo.
    DATA input TYPE ty_char30.
    foo( var = input ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap, [], Release.Newest, undefined, LanguageVersion.Cloud);
    expect(issues[0]?.getMessage()).to.contain("not compatible");
  });

  it("call method, xstring is incompatible with character parameter", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    TYPES ty TYPE c LENGTH 30.
    CLASS-METHODS foo IMPORTING bar TYPE ty.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD foo.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  DATA xstr TYPE xstring.
  lcl=>foo( xstr ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.contain("not compatible");
  });

  it("call method, ok, compatible", () => {
    const abap = `
TYPES ty_char20 TYPE c LENGTH 20.

CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS foo IMPORTING var TYPE ty_char20.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD foo.
    foo( 'foo' ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap, [], Release.Newest, undefined, LanguageVersion.Cloud);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("call method, ok, compatible, space", () => {
    const abap = `
TYPES ty_char2 TYPE c LENGTH 2.

CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS foo IMPORTING var TYPE ty_char2.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD foo.
    foo( space ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap, [], Release.Newest, undefined, LanguageVersion.Cloud);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("call method, error, derived from constant too long", () => {
    const abap = `
TYPES ty_char2 TYPE c LENGTH 2.

CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS foo IMPORTING var TYPE ty_char2.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD foo.
    foo( 'foo' ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap, [], Release.Newest, undefined, LanguageVersion.Cloud);
    expect(issues[0]?.getMessage()).to.contain("not compatible");
  });

  it("call method, ok, generic", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS foo IMPORTING var TYPE c.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD foo.
    foo( 'sdf' ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap, [], Release.Newest, undefined, LanguageVersion.Cloud);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("call method, ok, generic, with default", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS foo IMPORTING var TYPE c DEFAULT 'sdf'.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD foo.
    foo( 'sdf' ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap, [], Release.Newest, undefined, LanguageVersion.Cloud);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("not compatible, tables", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    TYPES: BEGIN OF ty,
             kind TYPE string,
           END OF ty.
    DATA mt_result TYPE STANDARD TABLE OF ty WITH DEFAULT KEY.
    TYPES rt TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
    METHODS foo RETURNING VALUE(rt) TYPE rt.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD foo.
    mt_result = foo( ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap, [], Release.Newest, undefined, LanguageVersion.Cloud);
    expect(issues[0]?.getMessage()).to.contain("Incompatible types");
  });

  it("not compatible, table types", () => {
    const abap = `
TYPES: BEGIN OF ty,
         kind TYPE string,
       END OF ty.
DATA tab1 TYPE STANDARD TABLE OF ty WITH DEFAULT KEY.

TYPES: BEGIN OF ty_result,
         sobjtype TYPE c LENGTH 4,
         sobjname TYPE c LENGTH 40,
       END OF ty_result.
DATA tab2 TYPE STANDARD TABLE OF ty_result WITH DEFAULT KEY.

tab1 = tab2.`;
    const issues = runProgram(abap, [], Release.Newest, undefined, LanguageVersion.Cloud);
    expect(issues[0]?.getMessage()).to.contain("Incompatible types");
  });

  it("not compatible, structure types", () => {
    const abap = `
TYPES: BEGIN OF ty,
         kind TYPE string,
       END OF ty.
DATA dat1 TYPE ty.

TYPES: BEGIN OF ty_result,
         sobjtype TYPE c LENGTH 4,
         sobjname TYPE c LENGTH 40,
       END OF ty_result.
DATA dat2 TYPE ty_result.

dat1 = dat2.`;
    const issues = runProgram(abap, [], Release.Newest, undefined, LanguageVersion.Cloud);
    expect(issues[0]?.getMessage()).to.contain("Incompatible types");
  });

  it("instantiating global interface, error", () => {
    const clas = `
      CLASS zcl_foobar DEFINITION PUBLIC FINAL CREATE PUBLIC.
        PUBLIC SECTION.
          METHODS bar..
      ENDCLASS.
      CLASS ZCL_FOOBAR IMPLEMENTATION.
        METHOD bar.
          DATA val TYPE REF TO zif_foobar.
          CREATE OBJECT val.
        ENDMETHOD.
      ENDCLASS.`;
    const intf =
      "INTERFACE zif_foobar PUBLIC.\n" +
      "ENDINTERFACE.";
    const issues = runMulti([
      {filename: "zcl_foobar.clas.abap", contents: clas},
      {filename: "zif_foobar.intf.abap", contents: intf}]);
    expect(issues[0]?.getMessage()).to.contain("Interface reference, cannot be instantiated");
  });

  it("structures, compatible, ok", () => {
    const abap = `
DATA: BEGIN OF data1,
        devclass TYPE c LENGTH 30,
        ctext    TYPE c LENGTH 60,
        as4user  TYPE c LENGTH 8,
      END OF data1.

DATA: BEGIN OF data2,
        devclass TYPE c LENGTH 30,
      END OF data2.

data2 = data1.
data1 = data2.`;
    const issues = runProgram(abap, [], Release.Newest, undefined, LanguageVersion.Cloud);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("input not compatible", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    TYPES: BEGIN OF ty1,
             devclass TYPE c LENGTH 30,
             dat      TYPE c LENGTH 2,
           END OF ty1.

    TYPES: BEGIN OF ty2,
             devclass TYPE c LENGTH 30,
           END OF ty2.

    METHODS foo.
    METHODS bar IMPORTING data TYPE ty2.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD foo.
    DATA data1 TYPE ty1.
    bar( data1 ).
  ENDMETHOD.
  METHOD bar.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap, [], Release.Newest, undefined, LanguageVersion.Cloud);
    expect(issues[0]?.getMessage()).to.contain("not compatible");
  });

  it("input not compatible, basic C and I", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS foo.
    METHODS bar IMPORTING data TYPE i.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD foo.
    DATA data1 TYPE c LENGTH 30.
    bar( data1 ).
  ENDMETHOD.
  METHOD bar.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap, [], Release.Newest, undefined, LanguageVersion.Cloud);
    expect(issues[0]?.getMessage()).to.contain("not compatible");
  });

  it("different field names, same types, ok", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    TYPES: BEGIN OF ty1,
             devclass1 TYPE c LENGTH 30,
           END OF ty1.

    TYPES: BEGIN OF ty2,
             devclass2 TYPE c LENGTH 30,
           END OF ty2.

    METHODS foo.
    METHODS bar IMPORTING data TYPE ty2.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD foo.
    DATA data1 TYPE ty1.
    bar( data1 ).
  ENDMETHOD.
  METHOD bar.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap, [], Release.Newest, undefined, LanguageVersion.Cloud);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("different field names, different types, error", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    TYPES: BEGIN OF ty1,
             devclass1 TYPE c LENGTH 30,
           END OF ty1.

    TYPES: BEGIN OF ty2,
             devclass2 TYPE i,
           END OF ty2.

    METHODS foo.
    METHODS bar IMPORTING data TYPE ty2.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD foo.
    DATA data1 TYPE ty1.
    bar( data1 ).
  ENDMETHOD.
  METHOD bar.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap, [], Release.Newest, undefined, LanguageVersion.Cloud);
    expect(issues[0]?.getMessage()).to.contain("not compatible");
  });

  it("types compatible", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS foo IMPORTING val TYPE i.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD foo.
    foo( '1' ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap, [], Release.Newest, undefined, LanguageVersion.Cloud);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("types compatible", () => {
    const abap = `
TYPES: BEGIN OF lty_notif,
         mandt TYPE c LENGTH 3,
         guid  TYPE c LENGTH 10,
       END OF lty_notif.

TYPES: BEGIN OF lty_notif_key,
         mandt TYPE c LENGTH 3,
       END OF lty_notif_key.

DATA lt_notif TYPE STANDARD TABLE OF lty_notif.
DATA lt_notif_key TYPE STANDARD TABLE OF lty_notif_key.

lt_notif_key = lt_notif.`;
    const issues = runProgram(abap, [], Release.Newest, undefined, LanguageVersion.Cloud);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("voided lines call", () => {
    const abap = `
TYPES: BEGIN OF ty,
         field TYPE string,
       END OF ty.
DATA voided TYPE STANDARD TABLE OF ty WITH DEFAULT KEY.
DATA lv TYPE i.
lv = lines( voided ).`;
    const issues = runProgram(abap, [], Release.Newest, undefined, LanguageVersion.Cloud);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("SY type field sequence", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    TYPES: BEGIN OF ty_syst_st,
             index      TYPE i,
             pagno      TYPE i,
             tabix      TYPE i,
             tfill      TYPE i,
             tlopc      TYPE i,
             tmaxl      TYPE i,
             toccu      TYPE i,
             ttabc      TYPE i,
             tstis      TYPE i,
             ttabi      TYPE i,
             dbcnt      TYPE i,
             fdpos      TYPE i,
             colno      TYPE i,
             linct      TYPE i,
             linno      TYPE i,
             linsz      TYPE i,
             pagct      TYPE i,
             macol      TYPE i,
             marow      TYPE i,
             tleng      TYPE i,
             sfoff      TYPE i,
             willi      TYPE i,
             lilli      TYPE i,
             subrc      TYPE i,
             fleng      TYPE i,
             cucol      TYPE i,
             curow      TYPE i,
             lsind      TYPE i,
             listi      TYPE i,
             stepl      TYPE i,
             tpagi      TYPE i,
             winx1      TYPE i,
             winy1      TYPE i,
             winx2      TYPE i,
             winy2      TYPE i,
             winco      TYPE i,
             winro      TYPE i,
             windi      TYPE i,
             srows      TYPE i,
             scols      TYPE i,
             loopc      TYPE i,
             folen      TYPE i,
             fodec      TYPE i,
             tzone      TYPE i,
             dayst(1)   TYPE c,
             ftype(1)   TYPE c,
             appli(2)   TYPE x,
             fdayw      TYPE int1,
             ccurs      TYPE p LENGTH 5 DECIMALS 0,
             ccurt      TYPE p LENGTH 5 DECIMALS 0,
             debug(1)   TYPE c,
             ctype(1)   TYPE c,
             input(1)   TYPE c,
             langu(1)   TYPE c,
             modno      TYPE i,
             batch(1)   TYPE c,
             binpt(1)   TYPE c,
             calld(1)   TYPE c,
             dynnr(4)   TYPE c,
             dyngr(4)   TYPE c,
             newpa(1)   TYPE c,
             pri40(1)   TYPE c,
             rstrt(1)   TYPE c,
             wtitl(1)   TYPE c,
             cpage      TYPE i,
             dbnam(20)  TYPE c,
             mandt      TYPE c LENGTH 3,
             prefx(3)   TYPE c,
             fmkey(3)   TYPE c,
             pexpi(1)   TYPE n,
             prini(1)   TYPE n,
             primm(1)   TYPE c,
             prrel(1)   TYPE c,
             playo(5)   TYPE c,
             prbig(1)   TYPE c,
             playp(1)   TYPE c,
             prnew(1)   TYPE c,
             prlog(1)   TYPE c,
             pdest(4)   TYPE c,
             plist(12)  TYPE c,
             pauth(2)   TYPE n,
             prdsn(6)   TYPE c,
             pnwpa(1)   TYPE c,
             callr(8)   TYPE c,
             repi2(40)  TYPE c,
             rtitl(70)  TYPE c,
             prrec(12)  TYPE c,
             prtxt(68)  TYPE c,
             prabt(12)  TYPE c,
             lpass(4)   TYPE c,
             nrpag(1)   TYPE c,
             paart(16)  TYPE c,
             prcop(3)   TYPE n,
             batzs(1)   TYPE c,
             bspld(1)   TYPE c,
             brep4(4)   TYPE c,
             batzo(1)   TYPE c,
             batzd(1)   TYPE c,
             batzw(1)   TYPE c,
             batzm(1)   TYPE c,
             ctabl(4)   TYPE c,
             dbsys(10)  TYPE c,
             dcsys(4)   TYPE c,
             macdb(4)   TYPE c,
             sysid(8)   TYPE c,
             opsys(10)  TYPE c,
             pfkey(20)  TYPE c,
             saprl(4)   TYPE c,
             tcode(20)  TYPE c,
             ucomm(70)  TYPE c,
             cfwae(5)   TYPE c,
             chwae(5)   TYPE c,
             spono(10)  TYPE n,
             sponr(10)  TYPE n,
             waers(5)   TYPE c,
             cdate      TYPE d,
             datum      TYPE d,
             slset(14)  TYPE c,
             subty(1)   TYPE x,
             subcs(1)   TYPE c,
             group(1)   TYPE c,
             ffile(8)   TYPE c,
             uzeit      TYPE t,
             dsnam(8)   TYPE c,
             tabid(8)   TYPE c,
             tfdsn(8)   TYPE c,
             uname(12)  TYPE c,
             lstat(16)  TYPE c,
             abcde(26)  TYPE c,
             marky(1)   TYPE c,
             sfnam(30)  TYPE c,
             tname(30)  TYPE c,
             msgli(60)  TYPE c,
             title(70)  TYPE c,
             entry(72)  TYPE c,
             lisel(255) TYPE c,
             uline(255) TYPE c,
             xcode(70)  TYPE c,
             cprog(40)  TYPE c,
             xprog(40)  TYPE c,
             xform(30)  TYPE c,
             ldbpg(40)  TYPE c,
             tvar0(20)  TYPE c,
             tvar1(20)  TYPE c,
             tvar2(20)  TYPE c,
             tvar3(20)  TYPE c,
             tvar4(20)  TYPE c,
             tvar5(20)  TYPE c,
             tvar6(20)  TYPE c,
             tvar7(20)  TYPE c,
             tvar8(20)  TYPE c,
             tvar9(20)  TYPE c,
             msgid(20)  TYPE c,
             msgty(1)   TYPE c,
             msgno(3)   TYPE n,
             msgv1(50)  TYPE c,
             msgv2(50)  TYPE c,
             msgv3(50)  TYPE c,
             msgv4(50)  TYPE c,
             oncom(1)   TYPE c,
             vline(1)   TYPE c,
             winsl(79)  TYPE c,
             staco      TYPE i,
             staro      TYPE i,
             datar(1)   TYPE c,
             host(32)   TYPE c,
             locdb(1)   TYPE c,
             locop(1)   TYPE c,
             datlo      TYPE d,
             timlo      TYPE t,
             zonlo(6)   TYPE c,
           END OF ty_syst_st.
    METHODS method1 IMPORTING foo TYPE ty_syst_st.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD method1.
    method1( sy ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap, [], Release.Newest, undefined, LanguageVersion.Cloud);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("sy-repid", () => {
    const abap = `WRITE sy-repid.`;
    const issues = runProgram(abap, [], Release.Newest, ".", LanguageVersion.Cloud);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("Loop at voided row into data ref", () => {
    const abap = `
DATA tab TYPE STANDARD TABLE OF voided WITH DEFAULT KEY.
LOOP AT tab REFERENCE INTO DATA(sdf).
  WRITE sdf->field.
ENDLOOP.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("voided row table type vs string", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    TYPES: BEGIN OF ty1,
             field1 TYPE c LENGTH 1,
             field2 TYPE string,
           END OF ty1.
    TYPES tt1 TYPE STANDARD TABLE OF ty1 WITH DEFAULT KEY.

    TYPES: BEGIN OF ty2,
             field1 TYPE c LENGTH 1,
             field2 TYPE voided,
           END OF ty2.
    TYPES tt2 TYPE STANDARD TABLE OF ty2 WITH DEFAULT KEY.

    METHODS method IMPORTING iv TYPE tt1.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD method.
    DATA foo TYPE tt2.
    method( foo ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("String template, missing return parameter", () => {
    const abap = `
CLASS lcl_heap DEFINITION.
  PUBLIC SECTION.
    METHODS add.
ENDCLASS.
CLASS lcl_heap IMPLEMENTATION.
  METHOD add.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  DATA lo_heap TYPE REF TO lcl_heap.
  CREATE OBJECT lo_heap.
  WRITE |<sdf{ lo_heap->add( ) }>|.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.contain("Method has no RETURNING value");
  });

  it("String template, not character like return type", () => {
    const abap = `
CLASS lcl_heap DEFINITION.
  PUBLIC SECTION.
    METHODS add RETURNING VALUE(ref) TYPE REF TO lcl_heap.
ENDCLASS.
CLASS lcl_heap IMPLEMENTATION.
  METHOD add.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  DATA lo_heap TYPE REF TO lcl_heap.
  CREATE OBJECT lo_heap.
  WRITE |<sdf{ lo_heap->add( ) }>|.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.contain("not character like");
  });

  it("write hex via string template", () => {
    const abap = `
DATA foo TYPE x LENGTH 10.
WRITE |{ foo }|.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("write xstring via string template", () => {
    const abap = `
DATA foo TYPE xstring.
WRITE |{ foo }|.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("write xsequence via string template", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS foo IMPORTING bar TYPE xsequence.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD foo.
    WRITE |{ bar }|.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, types offset/length, character", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    TYPES ty TYPE c LENGTH 2.
    CLASS-METHODS foo IMPORTING field TYPE ty.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD foo.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  DATA bar TYPE c LENGTH 3.
  lcl=>foo( bar(2) ).
  lcl=>foo( bar+1(2) ).
  lcl=>foo( bar+1 ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, types offset/length, hex", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    TYPES ty TYPE x LENGTH 2.
    CLASS-METHODS foo IMPORTING field TYPE ty.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD foo.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  DATA bar TYPE x LENGTH 3.
  lcl=>foo( bar(2) ).
  lcl=>foo( bar+1(2) ).
  lcl=>foo( bar+1 ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("error, hex length doesnt match", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    TYPES ty TYPE x LENGTH 2.
    CLASS-METHODS foo IMPORTING field TYPE ty.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD foo.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  DATA bar TYPE x LENGTH 3.
  lcl=>foo( bar ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.contain("Method parameter type not compatible");
  });

  it("error, char vs string", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS foo IMPORTING str TYPE string.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD foo.
    DATA cval TYPE c LENGTH 20.
    foo( cval ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.contain("Method parameter type not compatible");
  });

  it("ok, char vs string", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS foo IMPORTING str TYPE string.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD foo.
    foo( 'abc' ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, char vs string, another ok", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS foo IMPORTING str TYPE string.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD foo.
    foo( \` \` ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("to_upper, chars", () => {
    const abap = `
DATA lv_char TYPE c LENGTH 2.
lv_char = to_upper( lv_char ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("condense, chars", () => {
    const abap = `
DATA lv_char TYPE c LENGTH 2.
lv_char = condense( lv_char ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("error, string template alpha vs integer", () => {
    const abap = `
DATA bar TYPE c LENGTH 10.
bar = |{ 626 ALPHA = IN }|.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.contain("ALPHA");
  });

  it("ok, string template alpha vs integer", () => {
    const abap = `
DATA bar TYPE c LENGTH 10.
bar = |{ '626' ALPHA = IN }|.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, string template alpha, generic c, issue 4904", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS run
      IMPORTING iv_value         TYPE c
      RETURNING VALUE(rv_result) TYPE string.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD run.
    rv_result = |{ iv_value ALPHA = IN }|.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, string template alpha, generic csequence, issue 4904", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS run
      IMPORTING iv_value         TYPE csequence
      RETURNING VALUE(rv_result) TYPE string.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD run.
    rv_result = |{ iv_value ALPHA = IN }|.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, string template alpha, generic simple, issue 4904", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS run
      IMPORTING iv_value         TYPE simple
      RETURNING VALUE(rv_result) TYPE string.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD run.
    rv_result = |{ iv_value ALPHA = IN }|.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("error, string template alpha, field symbol typed numeric", () => {
    for (const option of ["IN", "OUT"]) {
      const abap = `
DATA r TYPE string.
FIELD-SYMBOLS <num> TYPE numeric.
r = |{ <num> ALPHA = ${option} }|.`;
      const issues = runProgram(abap);
      expect(issues.length, option).to.equal(1);
      expect(issues[0]?.getMessage(), option).to.contain("ALPHA");
    }
  });

  it("ok, string template, field symbol typed numeric, WIDTH", () => {
    const abap = `
DATA r TYPE string.
FIELD-SYMBOLS <num> TYPE numeric.
r = |{ <num> WIDTH = 10 }|.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, moves int8 vs i", () => {
    const abap = `
DATA a TYPE i.
DATA b TYPE int8.
a = b.
b = a.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("error, in8 vs i", () => {
    const abap = `
  CLASS lcl DEFINITION.
    PUBLIC SECTION.
      CLASS-METHODS foo IMPORTING val TYPE i.
  ENDCLASS.

  CLASS lcl IMPLEMENTATION.
    METHOD foo.
    ENDMETHOD.
  ENDCLASS.

  START-OF-SELECTION.
    DATA lv TYPE int8.
    lcl=>foo( lv ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.contain("Method parameter type not compatible");
  });

  it("error, in8 vs string", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS foo IMPORTING val TYPE string.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD foo.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  DATA lv TYPE int8.
  lcl=>foo( lv ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.contain("Method parameter type not compatible");
  });

  it("write int8, ok", () => {
    const abap = `
  DATA val TYPE int8.
  val = 2.
  WRITE val.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("GET BIT, error not byte like", () => {
    const abap = `
DATA lv_int TYPE i.
GET BIT 1 OF lv_int INTO DATA(lv_bit).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.contain("byte-like");
  });

  it("SET COUNTRY, unknown field", () => {
    const abap = `SET COUNTRY unknown.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.contain("not found");
  });

  it("SET COUNTRY, character-like field", () => {
    const abap = `
DATA country TYPE c LENGTH 3.
SET COUNTRY country.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(0);
  });

  it("CONVERT TEXT, unknown operand", () => {
    const abap = `
DATA hex TYPE xstring.
CONVERT TEXT unknown INTO SORTABLE CODE hex.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.contain("not found");
  });

  it("CONVERT TEXT, unknown target", () => {
    const abap = `CONVERT TEXT 'a' INTO SORTABLE CODE unknown.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.contain("not found");
  });

  it("CONVERT TEXT, inline declarations", () => {
    const abap = `
CONVERT TEXT 'a' INTO SORTABLE CODE DATA(ax).
CONVERT TEXT 'Z' INTO SORTABLE CODE FINAL(zx).
IF ax > zx.
ENDIF.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(0);
  });

  it("SET BIT, error not byte like", () => {
    const abap = `
DATA lv_int TYPE i.
SET BIT 1 OF lv_int.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.contain("byte-like");
  });

  it("SET BIT and GET BIT, generic data and simple parameters", () => {
    const abap = `
DATA i TYPE i.

FORM f1 USING v TYPE data.
  SET BIT 1 OF v.
  GET BIT 1 OF v INTO i.
ENDFORM.

FORM f2 USING v TYPE simple.
  SET BIT 1 OF v.
  GET BIT 1 OF v INTO i.
ENDFORM.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("SET BIT, error clike parameter", () => {
    const abap = `
FORM f1 USING v TYPE clike.
  SET BIT 1 OF v.
ENDFORM.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.contain("byte-like");
  });

  it("GET BIT, error clike parameter", () => {
    const abap = `
DATA i TYPE i.
FORM f1 USING v TYPE clike.
  GET BIT 1 OF v INTO i.
ENDFORM.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.contain("byte-like");
  });

  it("hex to clike not possible", () => {
    const abap = `
DATA hex TYPE xstring.
DATA int TYPE i.
int = strlen( hex ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.contain("not compatible");
  });

  it("string to hexlike not possible", () => {
    const abap = `
DATA str TYPE string.
DATA int TYPE i.
int = xstrlen( str ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.contain("not compatible");
  });

  it("ok, string constant to xsequence", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS foo IMPORTING bar TYPE xsequence.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD foo.
    foo( \`\` ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("concatenated constant to xstring, &&", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS foo IMPORTING val TYPE xstring.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD foo.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  lcl=>foo( 'AA' && 'AA' ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.contain("not compatible");
  });

  it("concatenated constant to xstring, string template", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS foo IMPORTING val TYPE xstring.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD foo.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  lcl=>foo( |AA| ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.contain("not compatible");
  });

  it("concatenated constant to xstring, string template, calculated", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS foo IMPORTING val TYPE xstring.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD foo.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  DATA str TYPE string.
  lcl=>foo( str && |A| ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.contain("not compatible");
  });

  it("template into xstring, ok", () => {
    const abap = `
DATA foo TYPE xstring.
foo = |AA|.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(0);
  });

  it("curly bracket constant to xstring", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS bar IMPORTING foo TYPE xstring.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD bar.
    bar( '{}' ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.contain("not compatible");
  });

  it("xsequence, text literal with a trailing blank, error", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS m IMPORTING bytes TYPE xsequence.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD m.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  lcl=>m( '0102 ' ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.contain("not compatible");
  });

  it("xsequence, empty text literal, error", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS m IMPORTING bytes TYPE xsequence.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD m.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  lcl=>m( '' ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.contain("not compatible");
  });

  it("xsequence, lower case text literal, error", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS m IMPORTING bytes TYPE xsequence.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD m.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  lcl=>m( 'abcd' ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.contain("not compatible");
  });

  it("xsequence, lower case string literal, error", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS m IMPORTING bytes TYPE xsequence.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD m.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  lcl=>m( \`ab\` ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.contain("not compatible");
  });

  it("xsequence, non hex text literal, error", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS m IMPORTING bytes TYPE xsequence.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD m.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  lcl=>m( 'XYZ1' ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.contain("not compatible");
  });

  it("xsequence, odd number of hex digits, ok", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS m IMPORTING bytes TYPE xsequence.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD m.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  lcl=>m( '012' ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("xsequence, hex text literal, ok", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS m IMPORTING bytes TYPE xsequence.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD m.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  lcl=>m( '0102' ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("xsequence, hex string literal, ok", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS m IMPORTING bytes TYPE xsequence.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD m.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  lcl=>m( \`0102\` ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("xstring, lower case text literal, error", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS m IMPORTING bytes TYPE xstring.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD m.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  lcl=>m( 'abcd' ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.contain("not compatible");
  });

  it("xstring, non hex string literal, error", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS m IMPORTING bytes TYPE xstring.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD m.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  lcl=>m( \`XYZ1\` ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.contain("not compatible");
  });

  it("xstring, hex string literal, ok", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS m IMPORTING bytes TYPE xstring.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD m.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  lcl=>m( \`0102\` ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("non hex character constant to xstring", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS bar IMPORTING foo TYPE xstring.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD bar.
    bar( 'q' ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.contain("not compatible");
  });

  it("float passed to int", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS foo IMPORTING i TYPE i.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD foo.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  DATA f TYPE f.
  lcl=>foo( f ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.contain("not compatible");
  });

  it("string passed to int", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS foo IMPORTING i TYPE i.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD foo.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  DATA in TYPE string.
  lcl=>foo( in ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.contain("not compatible");
  });

  it("concate in byte mode, ok", () => {
    const abap = `
DATA hex1 TYPE x LENGTH 1.
DATA hex2 TYPE x LENGTH 1.
CONCATENATE hex1 hex2 INTO DATA(sdf) IN BYTE MODE.
WRITE xstrlen( sdf ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, generic x parameter", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS generic CHANGING f TYPE x.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD generic.
    f+0(1) = f+1(1).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("error, generic x returning parameter", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS byte RETURNING VALUE(rv_byte) TYPE x.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD byte.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.equal("RETURNING parameter must be fully specified");
  });

  it("ok, method structured returning", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    TYPES ty_char10 TYPE c LENGTH 10.
    CLASS-METHODS method1 IMPORTING char10 TYPE ty_char10.
    TYPES: BEGIN OF ty,
             field TYPE c LENGTH 5,
           END OF ty.
    CLASS-METHODS method2 RETURNING VALUE(struc) TYPE ty.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD method1.
  ENDMETHOD.
  METHOD method2.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  lcl=>method1( lcl=>method2( )-field ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("no loop target, requires header line", () => {
    const abap = `
DATA tab TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
LOOP AT tab FROM 1 TO 2.
ENDLOOP.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.contain("no header");
  });

  it("TRANSPORTING NO FIELDS, only with WHERE", () => {
    const abap = `
DATA tab TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
LOOP AT tab FROM 1 TO 2 TRANSPORTING NO FIELDS.
ENDLOOP.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.contain("TRANSPORTING NO FIELDS only with WHERE");
  });

  it("calculated float to integer, method, ok", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS foo IMPORTING int TYPE i.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD foo.
    DATA val TYPE f.
    foo( val + 1 ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("method call, compatible", () => {
    const abap = `
CLASS lcl_stream DEFINITION.
  PUBLIC SECTION.
    TYPES ty_hex1 TYPE x LENGTH 1.
    CLASS-METHODS byte RETURNING VALUE(hex) TYPE ty_hex1.
ENDCLASS.

CLASS lcl_stream IMPLEMENTATION.
  METHOD byte.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  DATA lv_offset TYPE i.
  lv_offset = lcl_stream=>byte( ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("calculated float to integer, move, ok", () => {
    const abap = `
DATA val TYPE f.
DATA int TYPE i.
int = val + 1.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("to_mixed", () => {
    const abap = `
DATA m TYPE string.
m = to_mixed( val = |Hello World| sep  = | | ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("string to int, ok", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS foo IMPORTING int TYPE i.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD foo.
    foo( \`412\` ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("bit-not, variable not found", () => {
    const abap = `
DATA hex TYPE x LENGTH 1.
hex = BIT-NOT sdf.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
  });

  it("plus, variable not found", () => {
    const abap = `
DATA hex TYPE x LENGTH 1.
hex = + sdf.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
  });

  it("constant hex to xstring, not compatible", () => {
    const abap = `
CONSTANTS gc_magic TYPE x LENGTH 4 VALUE '11223344'.

CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS moo IMPORTING iv TYPE xstring.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD moo.
    moo( gc_magic ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.contain("Method parameter type not compatible");
  });

  it("xstring to hex, not compatible", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    TYPES ty_hex TYPE x LENGTH 8.
    METHODS foo IMPORTING hex TYPE ty_hex.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD foo.
    DATA xstr TYPE xstring.
    foo( xstr ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.contain("Method parameter type not compatible");
  });

  it("xstring to int, not compatible", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS foo IMPORTING int TYPE i.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD foo.
    DATA xstr TYPE xstring.
    foo( xstr ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.contain("Method parameter type not compatible");
  });

  it("no problem, dereferences", () => {
    const abap = `
FIELD-SYMBOLS <lv_data> TYPE any.
ASSIGN COMPONENT 'ASDF' OF STRUCTURE <lv_data> TO FIELD-SYMBOL(<lv_field>).
ASSIGN <lv_field>->* TO FIELD-SYMBOL(<lv_value>).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(0);
  });

  it("repeat(), occ, type ok", () => {
    const abap = `
DATA: character TYPE string,
      reps      TYPE string.
WRITE |{ repeat( val = character occ = reps ) }|.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(0);
  });

  it("ok, compatible", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    TYPES ty TYPE c LENGTH 2.

    METHODS foo IMPORTING bar TYPE string.
    METHODS bar RETURNING VALUE(asdf) TYPE ty.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD foo.
    foo( bar = bar( ) ).
  ENDMETHOD.
  METHOD bar.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(0);
  });

  it("ok, constant string vs generic C", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS foo IMPORTING bar TYPE c.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD foo.
    foo( |sdf| ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(0);
  });

  it("ok, calculated string vs generic C", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS foo IMPORTING bar TYPE c.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD foo.
    DATA lv_str TYPE string.
    foo( lv_str && |s| ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(0);
  });

  it("error expected, string is not compatible with generic C", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS foo IMPORTING bar TYPE c.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD foo.
    DATA lv_str TYPE string.
    foo( lv_str ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.contain("not compatible");
  });

  it("error expected, generic C is not compatible with string", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS add_log IMPORTING event TYPE string.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD add_log.
  ENDMETHOD.
ENDCLASS.

FORM add_log USING iv_text TYPE c.
  lcl=>add_log( EXPORTING event = iv_text ).
ENDFORM.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.contain("not compatible");
  });

  it("error expected, obj into xsequence", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS run IMPORTING foo TYPE xsequence.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD run.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  DATA lo TYPE REF TO lcl.
  lcl=>run( lo ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.contain("not compatible");
  });

  it("must supply argument to lines()", () => {
    const abap = `WRITE lines( ).`;
    const issues = runProgram(abap);
    expect(issues[0]).to.not.equal(undefined);
    expect(issues[0]?.getMessage()).to.contain("must be supplied");
  });

  it("tab into char, not compatible", () => {
    const abap = `
DATA tab TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
DATA char TYPE c LENGTH 1.
char = tab.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.contain("Incompatible types");
  });

  it("TRANSPORTING field not found in source", () => {
    const abap = `
TYPES: BEGIN OF ty,
         field1 TYPE i,
       END OF ty.
DATA tab TYPE STANDARD TABLE OF ty WITH DEFAULT KEY.
DATA row TYPE ty.
READ TABLE tab INDEX 1 INTO row TRANSPORTING noooo.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.contain("not found");
  });

  it("READ TABLE, COMPARING and TRANSPORTING with offset and length", () => {
    const abap = `
TYPES BEGIN OF ty_row.
TYPES k TYPE c LENGTH 3.
TYPES n TYPE i.
TYPES m TYPE i.
TYPES END OF ty_row.
DATA itab TYPE STANDARD TABLE OF ty_row WITH EMPTY KEY.
DATA wa TYPE ty_row.
READ TABLE itab INDEX 1 INTO wa COMPARING k+1(1).
READ TABLE itab INDEX 1 INTO wa TRANSPORTING k+1(2).
READ TABLE itab INDEX 1 INTO wa TRANSPORTING k(2) n.
READ TABLE itab INDEX 1 INTO wa COMPARING n TRANSPORTING m.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(0);
  });

  it("Generic class data, error expected", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-DATA gt_backup TYPE SORTED TABLE OF any.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.contain("generic");
  });

  it("TYPES, check for generics", () => {
    const abap = `
TYPES: BEGIN OF ty_backup,
         name   TYPE string,
         backup TYPE any,
       END OF ty_backup.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.contain("generic");
  });

  it("object ref to simple, not compatible", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS foo IMPORTING val TYPE simple.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD foo.
    foo( me ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.contain("Method parameter type not compatible");
  });

  it("itab to simple, not compatible", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS foo IMPORTING val TYPE simple.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD foo.
    DATA tab TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
    foo( tab ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.contain("Method parameter type not compatible");
  });

  it("dynamic assign, interface", () => {
    const abap = `
INTERFACE foo.
  CONSTANTS foo TYPE string VALUE 'moo'.
ENDINTERFACE.

START-OF-SELECTION.
  FIELD-SYMBOLS <bar> TYPE any.
  ASSIGN foo=>('FOO') TO <bar>.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(0);
  });

  it("dynamic assign, class", () => {
    const abap = `
CLASS clas DEFINITION.
  PUBLIC SECTION.
    CONSTANTS foo TYPE string VALUE 'moo'.
ENDCLASS.

CLASS clas IMPLEMENTATION.
ENDCLASS.

START-OF-SELECTION.
  FIELD-SYMBOLS <bar> TYPE any.
  ASSIGN clas=>('FOO') TO <bar>.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(0);
  });

  it("syntax error, inline not possible in this position,", () => {
    const abap = `
DATA: BEGIN OF ls_foo,
        bar TYPE i,
      END OF ls_foo.
MOVE-CORRESPONDING ls_foo TO data(ls_attri).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.contain(`"data" not found`);
  });

  it("sorted table cannot be sorted", () => {
    const abap = `
TYPES: BEGIN OF ty,
         text  TYPE t100-text,
         msgnr TYPE t100-msgnr,
       END OF ty.
DATA lt_t100 TYPE SORTED TABLE OF ty WITH UNIQUE KEY text.
SORT lt_t100 BY text.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.contain(`sorted`);
  });

  it("types already defined, constants vs types 1", () => {
    const abap = `
INTERFACE lcl1.
  TYPES foo TYPE i.
  DATA foo TYPE i.
ENDINTERFACE.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.contain(`already`);
  });

  it("types already defined, constants vs types 1", () => {
    const abap = `
INTERFACE lcl2.
  TYPES foo TYPE i.
  CONSTANTS foo TYPE i VALUE 2.
ENDINTERFACE.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.contain(`already`);
  });

  it("types already defined, constants vs types 1", () => {
    const abap = `
INTERFACE lcl3.
  DATA foo TYPE i.
  TYPES foo TYPE i.
ENDINTERFACE.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.contain(`already`);
  });

  it("types already defined, constants vs types 1", () => {
    const abap = `
INTERFACE lcl4.
  CONSTANTS foo TYPE i VALUE 2.
  TYPES foo TYPE i.
ENDINTERFACE.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.contain(`already`);
  });

  it("Ok, levels", () => {
    const abap = `
TYPES foo TYPE i.
INTERFACE lcl1.
  DATA foo TYPE i.
ENDINTERFACE.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(0);
    expect(issues[0]?.getMessage()).to.equals(undefined);
  });

  it("Ok, in method", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS bar.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD bar.
    TYPES foo TYPE i.
    DATA foo TYPE i.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equals(undefined);
    expect(issues.length).to.equal(0);
  });

  it("incompatible type, const int into string", () => {
    const abap = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS method1 IMPORTING str TYPE string.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD method1.
    method1( 123 ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.contain("not compatible");
  });

  it("incompatible type, int into int8 table", () => {
    const abap = `DATA tab TYPE STANDARD TABLE OF int8 WITH DEFAULT KEY.
DATA int TYPE i.
INSERT int INTO TABLE tab.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.contain("not compatible");
  });

  it("incompatible type, int into int8 table, method", () => {
    const abap = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS bar IMPORTING foo TYPE int8.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD bar.
    DATA int TYPE i.
    bar( int ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.contain("not compatible");
  });

  it("insert lines, compatible", () => {
    const abap = `
DATA tab1 TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
DATA tab2 TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
INSERT LINES OF tab1 INTO TABLE tab2.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
    expect(issues[0]?.getMessage()).to.equals(undefined);
  });

  it("ok, int8", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS foo IMPORTING sdf TYPE int8.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD foo.
    foo( 8 ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
    expect(issues[0]?.getMessage()).to.equals(undefined);
  });

  it("INSERT INITIAL LINE", () => {
    const abap = `
TYPES: BEGIN OF abap_componentdescr,
         name       TYPE string,
         type       TYPE i,
         as_include TYPE abap_bool,
         suffix     TYPE string,
       END OF abap_componentdescr.
TYPES abap_component_tab TYPE STANDARD TABLE OF abap_componentdescr WITH DEFAULT KEY.
DATA lt_components TYPE abap_component_tab.
FIELD-SYMBOLS <ls_component> TYPE abap_componentdescr.
INSERT INITIAL LINE INTO lt_components ASSIGNING <ls_component> INDEX 1.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equals(undefined);
  });

  it("INSERT INITIAL LINE ASSIGNING inline field symbol", () => {
    const abap = `
TYPES: BEGIN OF ty_item,
         a TYPE c LENGTH 1,
         b TYPE c LENGTH 1,
       END OF ty_item.
TYPES tt_item TYPE STANDARD TABLE OF ty_item WITH EMPTY KEY.
DATA lt_items TYPE tt_item.
INSERT INITIAL LINE INTO lt_items INDEX 1 ASSIGNING FIELD-SYMBOL(<fs_item>).
<fs_item>-a = 'A'.
<fs_item>-b = 'B'.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("packed1, DECIMALS must be specified in OO context", () => {
    const abap = `
CLASS zcl_foobar DEFINITION PUBLIC FINAL CREATE PUBLIC.
  PUBLIC SECTION.
    TYPES foo TYPE p LENGTH 10.
ENDCLASS.
CLASS zcl_foobar IMPLEMENTATION.
ENDCLASS.`;
    const issues = runClass(abap);
    expect(issues[0].getMessage()).to.contain("Specify DECIMALS");
  });

  it("packed2, DECIMALS must be specified in OO context", () => {
    const abap = `
CLASS zcl_foobar DEFINITION PUBLIC FINAL CREATE PUBLIC.
  PUBLIC SECTION.
    TYPES foo TYPE p.
ENDCLASS.
CLASS zcl_foobar IMPLEMENTATION.
ENDCLASS.`;
    const issues = runClass(abap);
    expect(issues[0].getMessage()).to.contain("Specify DECIMALS");
  });

  it("packed, DECIMALS must be specified in local OO context", () => {
    const abap = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    TYPES ty TYPE p LENGTH 8.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.contain("Specify DECIMALS");
  });

  it("packed without LENGTH and without DECIMALS, only the DECIMALS error", () => {
    const abap = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    TYPES ty TYPE p.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.contain("Specify DECIMALS");
  });

  const lengthMissing: {name: string, abap: string}[] = [
    {name: "TYPE c in class definition", abap: `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    TYPES ddlanguage TYPE c.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
ENDCLASS.`},
    {name: "TYPE n", abap: `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    TYPES ty TYPE n.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
ENDCLASS.`},
    {name: "TYPE x", abap: `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    TYPES ty TYPE x.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
ENDCLASS.`},
    {name: "TYPE p with DECIMALS", abap: `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    TYPES ty TYPE p DECIMALS 2.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
ENDCLASS.`},
    {name: "implicit type", abap: `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    TYPES ty.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
ENDCLASS.`},
    {name: "structure component", abap: `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    TYPES: BEGIN OF ty_s,
             f TYPE c,
           END OF ty_s.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
ENDCLASS.`},
    {name: "implicit structure component", abap: `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    TYPES: BEGIN OF ty_s,
             f,
           END OF ty_s.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
ENDCLASS.`},
    {name: "in a method", abap: `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS m.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD m.
    TYPES ty TYPE c.
  ENDMETHOD.
ENDCLASS.`},
    {name: "in an interface", abap: `INTERFACE lif.
  TYPES ty TYPE c.
ENDINTERFACE.`},
  ];

  for (const t of lengthMissing) {
    it("TYPES without LENGTH in OO context, " + t.name, () => {
      const issues = runProgram(t.abap);
      expect(issues.length).to.equals(1);
      expect(issues[0].getMessage()).to.contain("Specify LENGTH");
    });
  }

  it("TYPES with LENGTH in OO context, ok", () => {
    const abap = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    TYPES ty_c1(1) TYPE c.
    TYPES ty_c2 TYPE c LENGTH 1.
    TYPES ty_n(3) TYPE n.
    TYPES ty_x TYPE x LENGTH 2.
    TYPES ty_p TYPE p LENGTH 8 DECIMALS 2.
    TYPES ty_impl(1).
    TYPES ty_ref TYPE ty_c1.
    TYPES ty_d TYPE d.
    TYPES ty_t TYPE t.
    TYPES ty_str TYPE string.
    TYPES ty_f TYPE f.
    TYPES ty_tab TYPE STANDARD TABLE OF c WITH EMPTY KEY.
    TYPES ty_range TYPE RANGE OF c.
    CONSTANTS c_a TYPE c VALUE 'A'.
    DATA: BEGIN OF ms,
            f TYPE c,
          END OF ms.
    DATA mv TYPE n.
    METHODS m.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD m.
    DATA lv TYPE c.
    DATA lv_x TYPE x.
    DATA lv_impl.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equals(undefined);
  });

  it("TYPES without LENGTH outside OO context, ok", () => {
    const abap = `
TYPES ty_c TYPE c.
TYPES ty_p TYPE p.
TYPES ty_impl.
FORM f.
  TYPES ty_c2 TYPE c.
ENDFORM.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equals(undefined);
  });

  it("INSERT INITIAL LINE, ok", () => {
    const abap = `
TYPES: BEGIN OF ty_language,
         spras TYPE i,
       END OF ty_language.
DATA it_language TYPE STANDARD TABLE OF ty_language WITH DEFAULT KEY.
INSERT INITIAL LINE INTO it_language INDEX 1.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equals(undefined);
  });

  it("incompatible type, string into structure", () => {
    const abap = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    TYPES: BEGIN OF ty_data,
             content_type TYPE string,
             data         TYPE string,
           END OF ty_data.
    METHODS foo.
    METHODS data RETURNING VALUE(str) TYPE string.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD foo.
    DATA ls_data TYPE ty_data.
    ls_data = data( ).
  ENDMETHOD.

  METHOD data.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.contain("Incompatible types");
  });

  it("incompatible type, structure into char", () => {
    const abap = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    TYPES ty_char20 TYPE c LENGTH 20.
    METHODS method1 IMPORTING char TYPE ty_char20.
    METHODS method2.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD method1.
  ENDMETHOD.

  METHOD method2.
    DATA: BEGIN OF struc,
            short TYPE c LENGTH 10,
          END OF struc.
    method1( struc ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.contain("not compatible");
  });

  it("incompatible type, int into packed", () => {
    const abap = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    TYPES ty TYPE p LENGTH 11 DECIMALS 0.
    METHODS foo IMPORTING pp TYPE ty.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD foo.
    DATA int TYPE i.
    foo( int ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.contain("not compatible");
  });

  it("ok, int from code into packed", () => {
    const abap = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    TYPES ty TYPE p LENGTH 6 DECIMALS 1.
    METHODS foo IMPORTING bar TYPE ty.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD foo.
    foo( 22 ) .
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("ok, packed into generic packed parameter", () => {
    const abap = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    TYPES ty_short TYPE p LENGTH 2 DECIMALS 0.
    METHODS moo IMPORTING bar TYPE p.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD moo.
    DATA short TYPE ty_short.
    moo( short ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("ok, default packed into packed parameter", () => {
    const abap = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    TYPES ty TYPE p LENGTH 8 DECIMALS 0.
    METHODS bar IMPORTING moo TYPE ty.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD bar.
    DATA lv_tstmp1 TYPE p.
    bar( lv_tstmp1 ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("ok, decfloat34 assigned to generic packed parameter", () => {
    const abap = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS moo EXPORTING val TYPE p.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD moo.
    DATA i TYPE decfloat34.
    val = i.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("error for no field list", () => {
    const abap = `DATA target TYPE tab.
SELECT SINGLE FROM tab INTO target.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.contain("fields missing");
  });

  it("ok, field list", () => {
    const abap = `DATA target TYPE tab.
    SELECT ddtext INTO target FROM dd07t.
    ENDSELECT.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("not compatible, object vs cls", () => {
    const abap = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS foo IMPORTING obj TYPE REF TO lcl.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD foo.
    DATA o TYPE REF TO object.
    o = obj. " this is okay
    foo( o ). " this should give an error
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.contain("not compatible");
  });

  it("ok, SELECT into field list, low syntax dynamic", () => {
    const abap = `
    DATA lv_created TYPE sy-uname.
    DATA lv_changed TYPE sy-uname.
    SELECT created_by changed_by INTO (lv_created, lv_changed) FROM ('/IWBEP/I_V4_MSRV').
    ENDSELECT.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equals(undefined);
  });

  it("ok, SELECT dynamic field list", () => {
    const abap = `
TYPES:
  BEGIN OF ty_domain_value,
    domvalue_l TYPE domvalue_l,
    valpos     TYPE valpos,
    appval     TYPE ddappval,
    ddtext     TYPE val_text,
  END OF ty_domain_value.

DATA: lv_columns TYPE string,
      lv_tables  TYPE string,
      lv_where   TYPE string,
      ls_value   TYPE ty_domain_value,
      lv_order   TYPE string.

SELECT (lv_columns) FROM (lv_tables)
  INTO (ls_value-domvalue_l, ls_value-ddtext)
  WHERE (lv_where) ORDER BY (lv_order).

ENDSELECT.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equals(undefined);
  });

  it("ok, sy-repid with offset", () => {
    const abap = `
    IF sy-repid+0(1) = 'A'.
    ENDIF.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equals(undefined);
  });

  it("not compatible, xstring into string", () => {
    const abap = `CLASS lcl DEFINITION.
    PUBLIC SECTION.
      CLASS-METHODS foo
        IMPORTING
          bar TYPE string.
  ENDCLASS.
  CLASS lcl IMPLEMENTATION.
    METHOD foo.
      DATA xstr TYPE xstring.
      foo( xstr ).
    ENDMETHOD.
  ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.contain("not compatible");
  });

  it("structure into basic, not compatible", () => {
    const abap = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS moo IMPORTING int TYPE i.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD moo.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  DATA: BEGIN OF dat,
          foo TYPE i,
        END OF dat.
  lcl=>moo( dat ).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.contain("not compatible");
  });

  it("error, static call of instance method", () => {
    const abap = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS foo.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD foo.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  lcl=>foo( ).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.contain(" not static");
  });

  it("error, calling instance method inside static method", () => {
    const abap = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS bar.
    METHODS foo.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD foo.
  ENDMETHOD.
  METHOD bar.
    foo( ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.contain(" not static");
  });

  it("ok, calling instance method inside instance method", () => {
    const abap = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS bar.
    METHODS foo.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD foo.
  ENDMETHOD.
  METHOD bar.
    foo( ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("ok, calling static method inside static method", () => {
    const abap = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS bar.
    CLASS-METHODS foo.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD foo.
  ENDMETHOD.
  METHOD bar.
    foo( ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("error, me as RETURNING parameter name", () => {
    const abap = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS test RETURNING VALUE(me) TYPE REF TO data.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD test.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.contain("\"me\" is a reserved name");
  });

  it("error, me as attribute name", () => {
    const abap = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    DATA me TYPE REF TO data.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.contain("\"me\" is a reserved name");
  });

  it("error, me as inline variable name in method", () => {
    const abap = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS test.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD test.
    DATA(me) = \`abc\`.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.contain("\"me\" is a reserved name");
  });

  it("ok, me as variable name outside classes", () => {
    const abap = `DATA me TYPE i.
me = 2.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("error, FOR TESTING method in a class which is not a test class", () => {
    const abap = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS t FOR TESTING.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD t.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.contain("can only be defined in a test class");
  });

  it("ok, FOR TESTING method in a test class", () => {
    const abap = `CLASS ltcl DEFINITION FOR TESTING RISK LEVEL HARMLESS DURATION SHORT.
  PRIVATE SECTION.
    METHODS t FOR TESTING.
ENDCLASS.
CLASS ltcl IMPLEMENTATION.
  METHOD t.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("ok, FOR TESTING method in a subclass of a test class", () => {
    const abap = `CLASS ltcl_base DEFINITION FOR TESTING RISK LEVEL HARMLESS DURATION SHORT.
ENDCLASS.
CLASS ltcl_base IMPLEMENTATION.
ENDCLASS.
CLASS ltcl_sub DEFINITION INHERITING FROM ltcl_base.
  PRIVATE SECTION.
    METHODS t FOR TESTING.
ENDCLASS.
CLASS ltcl_sub IMPLEMENTATION.
  METHOD t.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("error, me read inside static method", () => {
    const abap = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS run.
  PRIVATE SECTION.
    CLASS-DATA foo TYPE REF TO object.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD run.
    foo = me.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.contain("\"me\" cannot be used in static methods");
  });

  it("error, me->method call inside class_constructor", () => {
    const abap = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS class_constructor.
    METHODS foo.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD class_constructor.
    me->foo( ).
  ENDMETHOD.
  METHOD foo.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.contain("\"me\" cannot be used in static methods");
  });

  it("error, me->attribute written inside static method", () => {
    const abap = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS run.
    DATA mv TYPE i.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD run.
    me->mv = 1.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.contain("\"me\" cannot be used in static methods");
  });

  it("ok, me inside instance method", () => {
    const abap = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS run.
    DATA mv TYPE i.
    DATA ref TYPE REF TO object.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD run.
    me->mv = 1.
    ref = me.
    me->run( ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("error, CALL METHOD instance method inside static method", () => {
    const abap = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS bar.
    METHODS foo.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD foo.
  ENDMETHOD.
  METHOD bar.
    CALL METHOD foo.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.contain(" not static");
  });

  it("error, component name is a ref to object", () => {
    const abap = `FIELD-SYMBOLS <lg_any> TYPE any.
DATA compo TYPE REF TO object.
ASSIGN COMPONENT compo OF STRUCTURE <lg_any> TO <lg_any>.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.contain("component name must be charlike");
  });

  it("ok, assign component", () => {
    const abap = `FIELD-SYMBOLS <lg_any> TYPE any.
ASSIGN COMPONENT 2 OF STRUCTURE <lg_any> TO <lg_any>.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
    expect(issues[0]?.getMessage()).to.equals(undefined);
  });

  it("error, not charlike1", () => {
    const abap = `DATA: BEGIN OF foo,
    int TYPE i,
  END OF foo.
WRITE |{ foo }|.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.contain("not character like");
  });

  it("error, not charlike2", () => {
    const abap = `DATA: BEGIN OF foo,
    int TYPE c LENGTH 10,
  END OF foo.
WRITE |{ foo }|.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.contain("not character like");
  });

  it("error, constructor method in interface", () => {
    const abap = `INTERFACE lif.
  METHODS constructor.
ENDINTERFACE.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.contain("Interfaces cannot have constructor methods");
  });

  it("Missing FROM", () => {
    const abap = `TYPES: BEGIN OF ty,
    strkorr TYPE c LENGTH 20,
  END OF ty.
DATA lt_e070 TYPE STANDARD TABLE OF ty WITH EMPTY KEY.
TYPES: BEGIN OF ty2,
    trkorr TYPE c LENGTH 20,
  END OF ty2.
DATA rt_trkorr TYPE STANDARD TABLE OF ty2 WITH EMPTY KEY.

SELECT trkorr INTO TABLE rt_trkorr
  FOR ALL ENTRIES IN lt_e070
  WHERE trkorr = lt_e070-strkorr
  AND trfunction = '2'.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.contain("Missing FROM");
  });

  it("not compatible, CREATE OBJECT", () => {
    const abap = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS constructor IMPORTING foo TYPE xstring.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD constructor.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  DATA lo TYPE REF TO lcl.
  CONSTANTS lc_hex TYPE x LENGTH 3 VALUE '290000'.
  CREATE OBJECT lo EXPORTING foo = lc_hex.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.contain("not compatible");
  });

  it("not compatible, NEW", () => {
    const abap = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS constructor IMPORTING foo TYPE xstring.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD constructor.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  DATA lo TYPE REF TO lcl.
  CONSTANTS lc_hex TYPE x LENGTH 3 VALUE '290000'.
  lo = NEW #( lc_hex ).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.contain("not compatible");
  });

  it("Method already declared in super", () => {
    const abap = `CLASS sup DEFINITION.
  PUBLIC SECTION.
    METHODS methodname.
ENDCLASS.

CLASS sup IMPLEMENTATION.
  METHOD methodname.
  ENDMETHOD.
ENDCLASS.

CLASS lcl DEFINITION INHERITING FROM sup.
  PUBLIC SECTION.
    METHODS methodname.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD methodname.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.contain("already declared");
  });

  it("Method already declared in super, but ok, its private", () => {
    const abap = `CLASS sup DEFINITION.
  PRIVATE SECTION.
    METHODS methodname.
ENDCLASS.

CLASS sup IMPLEMENTATION.
  METHOD methodname.
  ENDMETHOD.
ENDCLASS.

CLASS lcl DEFINITION INHERITING FROM sup.
  PUBLIC SECTION.
    METHODS methodname.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD methodname.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("Method already declared in super, but error, its private the other way around", () => {
    const abap = `CLASS sup DEFINITION.
  PUBLIC SECTION.
    METHODS methodname.
ENDCLASS.

CLASS sup IMPLEMENTATION.
  METHOD methodname.
  ENDMETHOD.
ENDCLASS.

CLASS lcl DEFINITION INHERITING FROM sup.
  PRIVATE SECTION.
    METHODS methodname.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD methodname.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.contain("already declared");
  });

  it("CONSTANTS structure, component SPACE in a class", () => {
    const abap = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CONSTANTS:
      BEGIN OF cs_type,
        text  TYPE string VALUE \`TEXT\`,
        space TYPE string VALUE \`SPACE\`,
      END OF cs_type.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.contain("SPACE");
  });

  it("CONSTANTS structure, component SPACE in an interface", () => {
    const abap = `INTERFACE lif.
    CONSTANTS:
      BEGIN OF cs_type,
        text  TYPE string VALUE \`TEXT\`,
        space TYPE string VALUE \`SPACE\`,
      END OF cs_type.
ENDINTERFACE.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.contain("SPACE");
  });

  it("CONSTANTS structure, nested component SPACE in a class", () => {
    const abap = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CONSTANTS:
      BEGIN OF cs_type,
        BEGIN OF inner,
          space TYPE c LENGTH 1 VALUE 'X',
        END OF inner,
      END OF cs_type.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.contain("SPACE");
  });

  it("CONSTANTS structure, component SPACER in a class, ok", () => {
    const abap = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CONSTANTS:
      BEGIN OF cs_type,
        text  TYPE string VALUE \`TEXT\`,
        spacer TYPE string VALUE \`SPACE\`,
      END OF cs_type.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("CONSTANTS structure, VALUE space in a class, ok", () => {
    const abap = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CONSTANTS:
      BEGIN OF cs_type,
        text  TYPE string VALUE \`TEXT\`,
        blank TYPE c LENGTH 1 VALUE space,
      END OF cs_type.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("CONSTANTS structure, component SPACE outside OO, ok", () => {
    const abap = `CONSTANTS:
      BEGIN OF cs_type,
        text  TYPE string VALUE \`TEXT\`,
        space TYPE string VALUE \`SPACE\`,
      END OF cs_type.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("Attribute named like a method of the super class", () => {
    const abap = `CLASS sup DEFINITION.
  PUBLIC SECTION.
    METHODS window.
ENDCLASS.

CLASS sup IMPLEMENTATION.
  METHOD window.
  ENDMETHOD.
ENDCLASS.

CLASS lcl DEFINITION INHERITING FROM sup.
  PUBLIC SECTION.
    DATA window TYPE abap_bool.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.contain("already declared");
  });

  it("Constant named like a protected method of the super class", () => {
    const abap = `CLASS sup DEFINITION.
  PROTECTED SECTION.
    METHODS window.
ENDCLASS.

CLASS sup IMPLEMENTATION.
  METHOD window.
  ENDMETHOD.
ENDCLASS.

CLASS lcl DEFINITION INHERITING FROM sup.
  PRIVATE SECTION.
    CONSTANTS window TYPE i VALUE 1.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.contain("already declared");
  });

  it("Event named like a method of the super class", () => {
    const abap = `CLASS sup DEFINITION.
  PUBLIC SECTION.
    METHODS window.
ENDCLASS.

CLASS sup IMPLEMENTATION.
  METHOD window.
  ENDMETHOD.
ENDCLASS.

CLASS lcl DEFINITION INHERITING FROM sup.
  PUBLIC SECTION.
    EVENTS window.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.contain("already declared");
  });

  it("Method named like an attribute of the super class", () => {
    const abap = `CLASS sup DEFINITION.
  PUBLIC SECTION.
    DATA window TYPE abap_bool.
ENDCLASS.

CLASS sup IMPLEMENTATION.
ENDCLASS.

CLASS lcl DEFINITION INHERITING FROM sup.
  PUBLIC SECTION.
    METHODS window.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD window.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.contain("already declared");
  });

  it("Attribute named like an attribute of the super class, reported once", () => {
    const abap = `CLASS sup DEFINITION.
  PROTECTED SECTION.
    DATA window TYPE abap_bool.
ENDCLASS.

CLASS sup IMPLEMENTATION.
ENDCLASS.

CLASS lcl DEFINITION INHERITING FROM sup.
  PUBLIC SECTION.
    CLASS-DATA window TYPE i.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.contain("already");
  });

  it("Attribute named like a private method of the super class, ok", () => {
    const abap = `CLASS sup DEFINITION.
  PRIVATE SECTION.
    METHODS window.
ENDCLASS.

CLASS sup IMPLEMENTATION.
  METHOD window.
  ENDMETHOD.
ENDCLASS.

CLASS lcl DEFINITION INHERITING FROM sup.
  PUBLIC SECTION.
    DATA window TYPE abap_bool.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("Method named like a private attribute of the super class, ok", () => {
    const abap = `CLASS sup DEFINITION.
  PRIVATE SECTION.
    DATA window TYPE abap_bool.
ENDCLASS.

CLASS sup IMPLEMENTATION.
ENDCLASS.

CLASS lcl DEFINITION INHERITING FROM sup.
  PUBLIC SECTION.
    METHODS window.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD window.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("Method redefinition visibility cannot be changed", () => {
    const abap = `CLASS sup DEFINITION.
  PROTECTED SECTION.
    METHODS bar.
ENDCLASS.

CLASS sup IMPLEMENTATION.
  METHOD bar.
  ENDMETHOD.
ENDCLASS.

CLASS lcl_test DEFINITION INHERITING FROM sup.
  PUBLIC SECTION.
    METHODS bar REDEFINITION.
ENDCLASS.

CLASS lcl_test IMPLEMENTATION.
  METHOD bar.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.contain("visibility cannot be changed");
  });

  it("ok, REDUCE, INIT 2nd", () => {
    const abap = `
TYPES string_table TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
DATA(split) = REDUCE string_table( LET split_input = |sdf|
  split_by    = |.|
  offset      = 0
  IN
  INIT string_result = VALUE string_table( )
   add = ||
  FOR index1 = 0 WHILE index1 <= strlen( split_input )
  NEXT
  string_result = COND #(
  WHEN index1 = strlen( split_input ) OR split_input+index1(1) = split_by
  THEN VALUE #( BASE string_result ( add ) )
  ELSE string_result )
  add    = COND #(
  WHEN index1 = strlen( split_input ) OR split_input+index1(1) = split_by
  THEN ||
  ELSE |{ add }{ split_input+index1(1) }| ) ).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("Method already declared in super, via alias, expect error", () => {
    const abap = `INTERFACE lif.
  METHODS get.
ENDINTERFACE.

CLASS top DEFINITION.
  PUBLIC SECTION.
    INTERFACES lif.
    ALIASES get FOR lif~get.
ENDCLASS.
CLASS top IMPLEMENTATION.
  METHOD get.
  ENDMETHOD.
ENDCLASS.

CLASS sub DEFINITION INHERITING FROM top.
  PUBLIC SECTION.
    METHODS get.
ENDCLASS.
CLASS sub IMPLEMENTATION.
  METHOD get.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.contain("already declared");
  });

  it("Constant already declared in super, via alias, expect error", () => {
    const abap = `INTERFACE lif.
  CONSTANTS get TYPE i VALUE 2.
ENDINTERFACE.

CLASS top DEFINITION.
  PUBLIC SECTION.
    INTERFACES lif.
    ALIASES get FOR lif~get.
ENDCLASS.
CLASS top IMPLEMENTATION.
ENDCLASS.

CLASS sub DEFINITION INHERITING FROM top.
  PUBLIC SECTION.
    METHODS get.
ENDCLASS.
CLASS sub IMPLEMENTATION.
  METHOD get.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.contain("already declared");
  });

  it("class constructors, ok", () => {
    const abap = `CLASS sup DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS class_constructor.
ENDCLASS.
CLASS sup IMPLEMENTATION.
  METHOD class_constructor.
  ENDMETHOD.
ENDCLASS.

CLASS lcl DEFINITION INHERITING FROM sup.
  PUBLIC SECTION.
    CLASS-METHODS class_constructor.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD class_constructor.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("class_constructor must be static, error", () => {
    const abap = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS class_constructor.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD class_constructor.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.contain("CLASS_CONSTRUCTOR must be static");
  });

  it("class_constructor in private section, error", () => {
    const abap = `CLASS lcl DEFINITION.
  PRIVATE SECTION.
    CLASS-METHODS class_constructor.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD class_constructor.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.contain("CLASS_CONSTRUCTOR must be declared in the public section");
  });

  it("class_constructor in protected section, error", () => {
    const abap = `CLASS lcl DEFINITION.
  PROTECTED SECTION.
    CLASS-METHODS class_constructor.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD class_constructor.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.contain("CLASS_CONSTRUCTOR must be declared in the public section");
  });

  it("class_constructor in private section of global class, error", () => {
    const abap = `CLASS zcl_foobar DEFINITION PUBLIC CREATE PUBLIC.
  PUBLIC SECTION.
  PRIVATE SECTION.
    CLASS-METHODS class_constructor.
    CLASS-DATA field TYPE i.
ENDCLASS.
CLASS zcl_foobar IMPLEMENTATION.
  METHOD class_constructor.
    field = 1.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runClass(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.contain("CLASS_CONSTRUCTOR must be declared in the public section");
  });

  it("ok, select from internal tab", () => {
    const abap = `TYPES: BEGIN OF ty,
    dat TYPE d,
  END OF ty.
DATA tab TYPE STANDARD TABLE OF ty.
SELECT SINGLE MIN( dat ) AS date
  FROM @tab AS t1
  INTO @DATA(lv_datum).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("voided TYPE STRUTURE", () => {
    const abap = `
DATA ls_data TYPE STRUCTURE FOR HIERARCHY /foo/bar.
CLEAR ls_data.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("DEFAULT, infer type", () => {
    const abap = `
    DATA tab TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
    DATA(sdf) = VALUE #( tab[ 1 ] DEFAULT VALUE #( ) ).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("ASSIGN component inline fs", () => {
    const abap = `
TYPES: BEGIN OF test,
         comp TYPE REF TO data,
       END OF test.
DATA var TYPE test.
ASSIGN COMPONENT 'COMP' OF STRUCTURE var TO FIELD-SYMBOL(<fs>).
ASSIGN <fs>->* TO FIELD-SYMBOL(<fs2>).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("ok, clike structure", () => {
    const abap = `
TYPES: BEGIN OF st_160,
         field1 TYPE c LENGTH 18,
         field2 TYPE c LENGTH 10,
       END OF st_160.

CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS moo IMPORTING data TYPE clike.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD moo.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  DATA foo TYPE st_160.
  lcl=>moo( foo ).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it.skip("fields inside TYPES cannot be generic", () => {
    const abap = `
TYPES: BEGIN OF ty,
         foo TYPE i,
       END OF ty.
TYPES: BEGIN OF ty_internal,
         dd05m TYPE TABLE OF ty,
       END OF ty_internal.`;
    const issues = runProgram(abap);
    expect(issues[0].getMessage()).to.contain("generic");
  });

  it("ref into structure, expect error", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    TYPES: BEGIN OF ty,
             foobar TYPE voided,
           END OF ty.
    METHODS foo IMPORTING struc TYPE ty.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD foo.
    DATA ref TYPE REF TO lcl.
    foo( ref ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal("Method parameter type not compatible");
  });

  it("xstring offset/length in writer position not possible", () => {
    const abap = `
DATA xstr TYPE xstring.
xstr+10 = 'AA'.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal("xstring/string offset/length in writer position not possible");
  });

  it("xstring offset/length in writer position not possible", () => {
    const abap = `
DATA xstr TYPE xstring.
xstr(1) = 'AA'.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal("xstring/string offset/length in writer position not possible");
  });

  it("string offset/length in writer position not possible", () => {
    const abap = `
DATA str TYPE string.
str+10 = 'AA'.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal("xstring/string offset/length in writer position not possible");
  });

  it("string offset/length in writer position not possible", () => {
    const abap = `
DATA str TYPE string.
str(1) = 'AA'.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal("xstring/string offset/length in writer position not possible");
  });

  it("CHANGING parameter must be supplied", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS foo
      IMPORTING sdfs TYPE string
      CHANGING chang TYPE string.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD foo.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  DATA lo TYPE REF TO lcl.
  lo->foo( 'sdf' ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(`Method "foo" has more than one importing or changing parameter`);
  });

  it("error if instantiating interface", () => {
    const abap = `
INTERFACE lif.
ENDINTERFACE.

START-OF-SELECTION.
  DATA foo TYPE REF TO lif.
  foo = NEW #( ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(`lif is an interface, cannot be instantiated`);
  });

  it("dynamic assign", () => {
    const abap = `
CLASS zlcl DEFINITION.
ENDCLASS.

CLASS zlcl IMPLEMENTATION.
ENDCLASS.

START-OF-SELECTION.
  FIELD-SYMBOLS <any> TYPE any.
  ASSIGN zlcl=>('INSTANCE') TO <any>.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("dynamic assign, 2", () => {
    const abap = `
CLASS zlcl DEFINITION.
  public section.
    class-data ref type ref to voided.
ENDCLASS.

CLASS zlcl IMPLEMENTATION.
ENDCLASS.

START-OF-SELECTION.
  FIELD-SYMBOLS <any> TYPE any.
  ASSIGN (zlcl=>ref)=>('INSTANCE') TO <any>.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("concatenate, must be charlike", () => {
    const abap = `
DATA lv_bit TYPE i.
DATA lv_bits TYPE string.
CONCATENATE lv_bit lv_bits INTO lv_bits.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal("Source type not compatible");
  });

  it("concatenate, target must be charlike", () => {
    const abap = `
DATA char1 TYPE c LENGTH 1.
DATA char2 TYPE c LENGTH 1.
DATA int TYPE i.
CONCATENATE char1 char2 INTO int.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal("Target type not compatible");
  });

  it("concatenate, table expression not allowed", () => {
    const abap = `
DATA lt_current TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
DATA lv_joined TYPE string.
CONCATENATE lt_current[ 1 ] lt_current[ 1 ] INTO lv_joined.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0]?.getMessage()).to.equal("CONCATENATE with table expression not possible");
  });

  it("constructor, ok, its a calculated value", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS constructor IMPORTING bar TYPE i.
    CLASS-METHODS ret RETURNING VALUE(ret) TYPE int8.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD constructor.
  ENDMETHOD.
  METHOD ret.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  DATA lo TYPE REF TO lcl.
  CREATE OBJECT lo EXPORTING bar = lcl=>ret( ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("concatenate, source table with header line", () => {
    const abap = `
DATA lv_html TYPE string.
DATA it_text(255) TYPE c OCCURS 0 WITH HEADER LINE.
CONCATENATE lv_html it_text
  INTO lv_html SEPARATED BY space.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("concatenate, target table with header line", () => {
    const abap = `
DATA lv_html TYPE string.
DATA it_text(255) TYPE c OCCURS 0 WITH HEADER LINE.
CONCATENATE lv_html lv_html
  INTO it_text SEPARATED BY space.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("concatenate, target table with header line, hex", () => {
    const abap = `
DATA lv_html TYPE x LENGTH 2.
DATA it_text(255) TYPE x OCCURS 0 WITH HEADER LINE.
CONCATENATE lv_html lv_html
  INTO it_text IN BYTE MODE.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("SELECT, IN, ok", () => {
    const abap = `
DATA lt_range TYPE RANGE OF t100-arbgb.
SELECT SINGLE * FROM t100 INTO @DATA(res) WHERE arbgb IN @lt_range.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("SELECT, IN, error", () => {
    const abap = `
    DATA lt_range TYPE i.
    SELECT SINGLE * FROM t100 INTO @DATA(res) WHERE arbgb IN @lt_range.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal("IN, not a table");
  });

  it("DELETE, IN, not a range table", () => {
    const abap = `
    DATA tab TYPE STANDARD TABLE OF t100-TEXT WITH EMPTY KEY.
    IF tab IS NOT INITIAL.
      DELETE FROM t100 WHERE TEXT IN @tab.
    ENDIF.`;
    const issues = runMulti([
      {filename: "zfoobar.prog.abap", contents: abap},
      {filename: "t100.tabl.xml", contents: tabl_t100xml},
    ]);
    expect(issues[0]?.getMessage()).to.equal("row structure of tab is not correct");
  });

  it("Error, run() does not return anything", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS run.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD run.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  DATA lv_html TYPE string.
  lv_html = lv_html && lcl=>run( ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal("Method has no RETURNING value");
  });

  it("C Generic cannot be used for inference", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS foo IMPORTING bar TYPE c.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD foo.
    DATA(sdfsd) = bar.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal("InlineData, generic type C cannot be used for inferred type");
  });

  it("incompatible, passing hex to int8", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS foo IMPORTING bar TYPE int8.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD foo.
    DATA hex TYPE x LENGTH 1.
    foo( hex ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.contain("Method parameter type not compatible");
  });

  it("ok, passing calculated hex to int8", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS foo IMPORTING bar TYPE int8.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD foo.
    DATA val1 TYPE int8.
    DATA val2 TYPE int8.
    foo( val1 + val2 ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("error, does not have header line MODIFY TABLE", () => {
    const abap = `
DATA mt_locals TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
DATA lv_index TYPE i.
DATA ii_value TYPE i.
MODIFY TABLE mt_locals INDEX lv_index FROM ii_value.`;
    const issues = runProgram(abap);
    expect(issues[0].getMessage()).to.contain("Table does not have header line");
  });

  it("error, short forms without header line, MODIFY and INSERT, #1790", () => {
    const statements = ["MODIFY lt_tab.", "MODIFY lt_tab INDEX 1.", "MODIFY TABLE lt_tab.", "INSERT lt_tab."];
    for (const statement of statements) {
      const abap = `
DATA lt_tab TYPE STANDARD TABLE OF i WITH EMPTY KEY.
${statement}`;
      const issues = runProgram(abap);
      expect(issues[0]?.getMessage(), statement).to.contain("Table does not have header line");
    }
  });

  it("error, table with header line passed to a table parameter, #3209", () => {
    const calls = ["lcl=>foo( tab ).", "lcl=>foo( sdf = tab ).", "lcl=>bar( sdf = tab other = 1 )."];
    for (const call of calls) {
      const abap = `
TYPES ty1 TYPE STANDARD TABLE OF i WITH DEFAULT KEY.

CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS foo IMPORTING sdf TYPE ty1.
    CLASS-METHODS bar IMPORTING sdf TYPE ty1 other TYPE i.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD foo.
  ENDMETHOD.
  METHOD bar.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  DATA tab TYPE i OCCURS 0 WITH HEADER LINE.
  ${call}`;
      const issues = runProgram(abap);
      expect(issues[0]?.getMessage(), call).to.contain("is the header line");
    }
  });

  it("ok, table body of a table with header line passed to a table parameter, #3209", () => {
    const abap = `
TYPES ty1 TYPE STANDARD TABLE OF i WITH DEFAULT KEY.

CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS foo IMPORTING sdf TYPE ty1.
    CLASS-METHODS int IMPORTING val TYPE i.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD foo.
  ENDMETHOD.
  METHOD int.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  DATA tab TYPE i OCCURS 0 WITH HEADER LINE.
  DATA plain TYPE ty1.
  lcl=>foo( tab[] ).
  lcl=>foo( sdf = tab[] ).
  lcl=>foo( plain ).
  lcl=>int( tab ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, table with header line passed to built-in functions", () => {
    const abap = `
DATA foo TYPE i.
SELECT-OPTIONS s_messag FOR foo.
DATA tab TYPE i OCCURS 0 WITH HEADER LINE.

START-OF-SELECTION.
  ASSERT lines( s_messag ) > 0.
  ASSERT lines( tab ) > 0.
  ASSERT line_exists( tab[ table_line = 1 ] ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, short forms with header line, MODIFY and INSERT, #1790", () => {
    const abap = `
DATA lt_hl TYPE i OCCURS 0 WITH HEADER LINE.
MODIFY lt_hl INDEX 1.
MODIFY TABLE lt_hl.
INSERT lt_hl.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("error, DELETE TABLE without header line, #1790", () => {
    const statements = ["DELETE TABLE lt_tab.", "LOOP AT lt_tab INTO DATA(row). DELETE TABLE lt_tab. ENDLOOP."];
    for (const statement of statements) {
      const abap = `
DATA lt_tab TYPE STANDARD TABLE OF i WITH EMPTY KEY.
${statement}`;
      const issues = runProgram(abap);
      expect(issues[0]?.getMessage(), statement).to.contain("Table does not have header line");
    }
  });

  it("ok, DELETE itab inside LOOP deletes the current line, and short forms with header line, #1790", () => {
    const abap = `
DATA lt_tab TYPE STANDARD TABLE OF i WITH EMPTY KEY.
DATA lt_hl TYPE i OCCURS 0 WITH HEADER LINE.
LOOP AT lt_tab INTO DATA(row).
  DELETE lt_tab.
ENDLOOP.
DELETE lt_hl.
DELETE TABLE lt_hl.
DELETE lt_tab INDEX 1.
DELETE TABLE lt_tab FROM 1.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, MODIFY INDEX FROM", () => {
    const abap = `
DATA mt_locals TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
DATA lv_index TYPE i.
DATA ii_value TYPE i.
MODIFY mt_locals INDEX lv_index FROM ii_value.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, MODIFY TABLE FROM", () => {
    const abap = `
DATA rt_variables TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
DATA ls_variable LIKE LINE OF rt_variables.
MODIFY TABLE rt_variables FROM ls_variable.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("RADIOBUTTON and LENGTH not possible together", () => {
    const abap = `
PARAMETERS p_conf TYPE c LENGTH 1 RADIOBUTTON GROUP g1 DEFAULT 'X'.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal("RADIOBUTTON and LENGTH not possible together");
  });

  it("USER-COMMAND and LENGTH not possible together", () => {
    const abap = `
PARAMETERS p_view   TYPE c LENGTH 10 AS LISTBOX VISIBLE LENGTH 18 USER-COMMAND view.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal("USER-COMMAND and LENGTH not possible together");
  });

  it("ok, USER-COMMAND and VISIBLE LENGTH", () => {
    const abap = `
PARAMETERS p_view TYPE c AS LISTBOX VISIBLE LENGTH 18 USER-COMMAND view.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("CLASS-DATA REF TO ANY is generic", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-DATA foo TYPE REF TO any.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(`A generic type cannot be specified after "REF TO"`);
  });

  it("ok changing type DATA", () => {
    const abap = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS foo CHANGING bar TYPE data.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD foo.
    DATA lv_str TYPE string.
    foo( CHANGING bar = lv_str ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok changing type DATA 2", () => {
    const abap = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS foo CHANGING bar TYPE data.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD foo.
    TYPES: BEGIN OF ty,
             sdf TYPE i,
             bar TYPE REF TO object,
           END OF ty.
    DATA lv_str TYPE ty.
    foo( CHANGING bar = lv_str ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok importing type DATA, struc", () => {
    const abap = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS foo IMPORTING bar TYPE data.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD foo.
    TYPES: BEGIN OF ty,
             sdf TYPE i,
             bar TYPE REF TO object,
           END OF ty.
    DATA struc TYPE ty.
    foo( struc ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("template type DATA", () => {
    const abap = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS foo IMPORTING bar TYPE data.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD foo.
    WRITE |{ bar }|.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, dereference data", () => {
    const abap = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS foo IMPORTING bar TYPE data.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD foo.
    FIELD-SYMBOLS <any> TYPE any.
    ASSIGN bar->* TO <any>.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, refs and fs", () => {
    const abap = `
FIELD-SYMBOLS <lg_ecatt_object> TYPE data.
DATA lo_ecatt_sp                TYPE REF TO object.
lo_ecatt_sp = <lg_ecatt_object>.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, changing deep data", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS foo CHANGING data TYPE data.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD foo.
    TYPES: BEGIN OF ty_data,
             abap    TYPE i,
             foo     TYPE string,
             another TYPE string,
           END OF ty_data.
    DATA ls_data TYPE STANDARD TABLE OF ty_data WITH DEFAULT KEY.
    foo( CHANGING data = ls_data ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, refs of data data", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS method2 CHANGING data TYPE data.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD method2.
    DATA lr_actual TYPE REF TO data.
    method2( CHANGING data = lr_actual ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, data is clike", () => {
    const abap = `
FIELD-SYMBOLS <data> TYPE data.
DATA str TYPE string.
CONCATENATE 'a' <data> INTO str.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, create object data", () => {
    const abap = `
FIELD-SYMBOLS <data> TYPE data.
CREATE OBJECT <data> TYPE ('sdfsdffsd').`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("error, object not clike", () => {
    const abap = `
DATA foo TYPE REF TO object.
WRITE / foo.`;
    const issues = runProgram(abap);
    expect(issues[0].getMessage()).to.contain("Source not character like");
  });

  it("ok, WRITE utclong", () => {
    const abap = `
DATA u TYPE utclong.
DATA c TYPE c LENGTH 40.
WRITE u.
WRITE: / u, 'x'.
WRITE u TO c.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("error, data reference not clike", () => {
    const abap = `
DATA r TYPE REF TO i.
WRITE r.`;
    const issues = runProgram(abap);
    expect(issues[0].getMessage()).to.contain("Source not character like");
  });

  it("error, GET REFERENCE generic + inline", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS foo IMPORTING iv_data TYPE any.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD foo.
    GET REFERENCE OF iv_data INTO DATA(sdfs).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0].getMessage()).to.contain("GET REFERENCE generic and inline declaration not possible");
  });

  it("error, not compatible, move structure into int", () => {
    const abap = `
TYPES: BEGIN OF ty_function,
         typeidx TYPE i,
         codeidx TYPE i,
       END OF ty_function.
DATA ls_function TYPE ty_function.
DATA rv_type TYPE i.
rv_type = ls_function.`;
    const issues = runProgram(abap);
    expect(issues[0].getMessage()).to.contain("Incompatible types");
  });

  it("error, not compatible, READ TABLE", () => {
    const abap = `
TYPES: BEGIN OF ty_function,
         typeidx TYPE i,
         codeidx TYPE i,
       END OF ty_function.
TYPES ty_functions TYPE STANDARD TABLE OF ty_function WITH DEFAULT KEY.

DATA rv_type TYPE i.
DATA lv_index TYPE i.
DATA mt_functions TYPE ty_functions.
READ TABLE mt_functions INDEX lv_index INTO rv_type.`;
    const issues = runProgram(abap);
    expect(issues[0].getMessage()).to.contain("Incompatible types");
  });

  it("error, not compatible, APPEND", () => {
    const abap = `
TYPES: BEGIN OF ty_function,
         typeidx TYPE i,
         codeidx TYPE i,
       END OF ty_function.
TYPES ty_functions TYPE STANDARD TABLE OF ty_function WITH DEFAULT KEY .

DATA rv_type TYPE i.
DATA lv_index TYPE i.
DATA mt_functions TYPE ty_functions.

APPEND rv_type TO mt_functions.`;
    const issues = runProgram(abap);
    expect(issues[0].getMessage()).to.contain("Incompatible types");
  });

  it("error, not compatible, CONV", () => {
    const abap = `
DATA: BEGIN OF foo,
        bar TYPE i,
      END OF foo.
DATA(sdf) = CONV i( foo ).`;
    const issues = runProgram(abap);
    expect(issues[0].getMessage()).to.contain("Types not compatible");
  });

  it("types ok, APPEND", () => {
    const abap = `
    DATA lv_integer TYPE string.
    DATA lv_offset TYPE i.
    DATA lv_length TYPE i.
    TYPES ty_split TYPE i .
    TYPES ty_split_tt TYPE STANDARD TABLE OF ty_split WITH DEFAULT KEY .
    DATA mt_split TYPE ty_split_tt .
    APPEND lv_integer+lv_offset(lv_length) TO mt_split.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("types ok, APPEND LINES", () => {
    const abap = `
    DATA tab TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
    APPEND LINES OF tab TO tab.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("types ok, structure into string", () => {
    const abap = `
TYPES: BEGIN OF ty,
         name TYPE c LENGTH 10,
       END OF ty.
DATA ls TYPE ty.
DATA key_name TYPE string.
key_name = ls.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("types ok, READ TABLE", () => {
    const abap = `
TYPES: BEGIN OF ty,
         name TYPE c LENGTH 10,
       END OF ty.
DATA keys TYPE STANDARD TABLE OF ty WITH DEFAULT KEY.
DATA row LIKE LINE OF keys.
DATA key_name TYPE string.

row-name = 'hello'.
APPEND row TO keys.

READ TABLE keys INDEX 1 INTO key_name.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("types ok, READ TABLE FROM structured", () => {
    const abap = `
TYPES: BEGIN OF ty,
         int TYPE i,
       END OF ty.
DATA lt_fonts TYPE HASHED TABLE OF ty WITH UNIQUE KEY int.
DATA ls_font TYPE ty.
READ TABLE lt_fonts FROM ls_font TRANSPORTING NO FIELDS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("types ok, char from structure", () => {
    const abap = `
DATA: BEGIN OF stru,
        field1 TYPE c LENGTH 2,
        field2 TYPE c LENGTH 2,
      END OF stru.
DATA target TYPE c LENGTH 3.
stru-field1 = '12'.
stru-field2 = '34'.
target = stru.
WRITE target.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("hex generic, ok", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS foo IMPORTING iv_x TYPE x.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD foo.
    CONSTANTS lc_mask TYPE x VALUE 112.
    DATA lv_xtype TYPE x.
    lv_xtype = iv_x BIT-AND lc_mask.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("binary operation, char not good, XOR", () => {
    const abap = `
DATA lv_hex TYPE x LENGTH 8.
lv_hex = lv_hex BIT-XOR 'FFFFFFFFFFFFFFFF'.`;
    const issues = runProgram(abap);
    expect(issues[0].getMessage()).to.contain("only valid for XSTRING or HEX");
  });

  it("binary operation, char not good, XOR", () => {
    const abap = `
DATA lv_hex TYPE x LENGTH 8.
lv_hex = lv_hex BIT-XOR 'FFFFFFFFFFFFFFFF'.`;
    const issues = runProgram(abap);
    expect(issues[0].getMessage()).to.contain("only valid for XSTRING or HEX");
  });

  it("binary operation, char not good, XOR, opposite", () => {
    const abap = `
DATA lv_hex TYPE x LENGTH 8.
lv_hex = 'FFFFFFFFFFFFFFFF' BIT-XOR lv_hex.`;
    const issues = runProgram(abap);
    expect(issues[0].getMessage()).to.contain("only valid for XSTRING or HEX");
  });

  it("binary operation, char not good, XOR", () => {
    const abap = `
DATA lv_hex TYPE x LENGTH 8.
lv_hex = lv_hex BIT-OR 'FFFFFFFFFFFFFFFF'.`;
    const issues = runProgram(abap);
    expect(issues[0].getMessage()).to.contain("only valid for XSTRING or HEX");
  });

  it("binary operation, char not good, XOR", () => {
    const abap = `
DATA lv_hex TYPE x LENGTH 8.
lv_hex = lv_hex BIT-AND 'FFFFFFFFFFFFFFFF'.`;
    const issues = runProgram(abap);
    expect(issues[0].getMessage()).to.contain("only valid for XSTRING or HEX");
  });

  it("APPEND LINES OF vs header line", () => {
    const abap = `
TYPES: BEGIN OF ty,
         data TYPE i,
       END OF ty.
DATA li_users_tmp TYPE STANDARD TABLE OF ty WITH DEFAULT KEY.
DATA li_users TYPE STANDARD TABLE OF ty WITH HEADER LINE.
APPEND LINES OF li_users_tmp TO li_users.
APPEND LINES OF li_users TO li_users_tmp.
APPEND LINES OF li_users TO li_users.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("error CHANGING inline", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS bar CHANGING foo TYPE i.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD bar.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  lcl=>bar( CHANGING foo = DATA(sdf) ).`;
    const issues = runProgram(abap);
    expect(issues[0].getMessage()).to.contain("CHANGING cannot be inlined");
  });

  it("bad input to strlen()", () => {
    const abap = `
DATA lv_ref TYPE REF TO object.
WRITE strlen( lv_ref ).`;
    const issues = runProgram(abap);
    expect(issues[0].getMessage()).to.contain("Method parameter type not compatible");
  });

  it("bad input to DO", () => {
    const abap = `
DATA foo TYPE REF TO object.
DO foo TIMES.
ENDDO.`;
    const issues = runProgram(abap);
    expect(issues[0].getMessage()).to.contain("DO TIMES must be numeric");
  });

  it("not compatible", () => {
    const abap = `
DATA mt_functions TYPE STANDARD TABLE OF string WITH EMPTY KEY.
INSERT 'hello' INTO TABLE mt_functions.`;
    const issues = runProgram(abap);
    expect(issues[0].getMessage()).to.contain("Types not compatible");
  });

  it("not compatible, character-like data object into a numeric table, #2455", () => {
    const sources = ["str", "char"];
    for (const source of sources) {
      const abap = `
DATA str TYPE string.
DATA char TYPE c LENGTH 10.
DATA int_tab TYPE STANDARD TABLE OF i WITH EMPTY KEY.
INSERT ${source} INTO TABLE int_tab.`;
      const issues = runProgram(abap);
      expect(issues[0]?.getMessage(), source).to.contain("Types not compatible");
    }
  });

  it("ok, character-like data object converted into a numeric table by index", () => {
    const abap = `
DATA itab TYPE STANDARD TABLE OF i WITH EMPTY KEY.
DATA wa TYPE c LENGTH 3 VALUE '7'.
DATA str TYPE string VALUE '8'.
INSERT wa INTO itab INDEX 1.
INSERT str INTO itab INDEX 1.
LOOP AT itab INTO DATA(row).
  INSERT wa INTO itab.
ENDLOOP.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, numeric data object into a numeric table, #2455", () => {
    const abap = `
DATA int TYPE i.
DATA int_tab TYPE STANDARD TABLE OF i WITH EMPTY KEY.
DATA str_tab TYPE STANDARD TABLE OF string WITH EMPTY KEY.
DATA str TYPE string.
INSERT int INTO TABLE int_tab.
INSERT 5 INTO TABLE int_tab.
INSERT str INTO TABLE str_tab.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("Field defined twice in inline value", () => {
    const abap = `
TYPES: BEGIN OF ty,
         field1 TYPE i,
       END OF ty.
DATA stru TYPE ty.

stru = VALUE #(
  field1 = 2
  field1 = 2 ).`;
    const issues = runProgram(abap);
    expect(issues[0].getMessage()).to.contain("Duplicate field assignment");
  });

  it("Field defined twice in NEW of a data type, #147", () => {
    const abap = `
TYPES: BEGIN OF ty,
         f TYPE i,
         s TYPE string,
       END OF ty.
DATA stref TYPE REF TO ty.
stref = NEW ty( f = 1 f = 2 ).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.contain("Duplicate field assignment");
  });

  it("Field defined twice in NEW #, other case, after LET, #147", () => {
    const abap = `
TYPES: BEGIN OF ty,
         f TYPE i,
         s TYPE string,
       END OF ty.
DATA stref TYPE REF TO ty.
stref = NEW #( LET x = 1 IN f = x s = \`a\` F = 2 ).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.contain("Duplicate field assignment");
  });

  it("ok, each field once in NEW of a data type, #147", () => {
    const abap = `
TYPES: BEGIN OF ty,
         f TYPE i,
         s TYPE string,
       END OF ty.
DATA stref TYPE REF TO ty.
stref = NEW #( LET x = 1 IN f = x s = \`a\` ).
stref = NEW ty( f = 1 s = \`a\` ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("Field defined twice in inline table value", () => {
    const abap = `
TYPES: BEGIN OF ty_probe,
         a TYPE string,
         b TYPE string,
       END OF ty_probe.
DATA lt_probe TYPE STANDARD TABLE OF ty_probe WITH EMPTY KEY.
DATA ls_probe TYPE ty_probe.
lt_probe = VALUE #(
  a = 'DEF'
  ( b = 'R1' )
  ( b = 'R2' a = 'OVR' )
  ( b = 'R3' ) ).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.contain("Duplicate field assignment");
  });

  it("KEY cannot be string", () => {
    const abap = `
DATA mt_names TYPE STANDARD TABLE OF string WITH EMPTY KEY.
DATA iv_name TYPE string.
READ TABLE mt_names WITH KEY iv_name INTO DATA(lv_name).`;
    const issues = runProgram(abap);
    expect(issues[0].getMessage()).to.contain("Key cannot be string or table or reference");
  });

  it("READ TABLE, bad compare", () => {
    const abap = `
TYPES: BEGIN OF ty,
         name   TYPE string,
         module TYPE REF TO object,
       END OF ty.
DATA str TYPE string.
DATA it_imports TYPE STANDARD TABLE OF ty.
READ TABLE it_imports WITH KEY module = str INTO DATA(ls_import).`;
    const issues = runProgram(abap);
    expect(issues[0].getMessage()).to.contain("ComponentCompareSimple, incompatible types");
  });

  it("INSERT, not an internal table", () => {
    const abap = `
DATA: BEGIN OF lt_table,
        foo TYPE i,
      END OF lt_table.
INSERT INITIAL LINE INTO lt_table.`;
    const issues = runProgram(abap);
    expect(issues[0].getMessage()).to.contain("INSERT target must be a table");
  });

  it("INSERT, not an internal table, generics", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS foo CHANGING data TYPE data.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD foo.
    FIELD-SYMBOLS <any> TYPE any.
    INSERT <any> INTO TABLE data.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0].getMessage()).to.contain("INSERT target must be a table");
  });

  it("INSERT, ok, generics", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS foo IMPORTING data TYPE data.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD foo.
    FIELD-SYMBOLS <any> TYPE any.
    FIELD-SYMBOLS <at> TYPE ANY TABLE.
    ASSIGN data TO <at>.
    INSERT <any> INTO TABLE <at>.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("READ TABLE, ok", () => {
    const abap = `
DATA lt_list TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
READ TABLE lt_list TRANSPORTING NO FIELDS WITH TABLE KEY table_line = 2.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("READ TABLE, ok, ref", () => {
    const abap = `
DATA lt_list TYPE STANDARD TABLE OF REF TO object WITH DEFAULT KEY.
DATA ref TYPE REF TO object.
READ TABLE lt_list TRANSPORTING NO FIELDS WITH TABLE KEY table_line = ref.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("READ TABLE, ok, objects", () => {
    const abap = `
INTERFACE lif.
ENDINTERFACE.

CLASS lcl DEFINITION.
  PUBLIC SECTION.
    INTERFACES lif.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
ENDCLASS.

TYPES ty_repo_list TYPE STANDARD TABLE OF REF TO lif WITH DEFAULT KEY.
DATA tab TYPE ty_repo_list.
DATA ref TYPE REF TO lcl.
READ TABLE tab TRANSPORTING NO FIELDS WITH TABLE KEY table_line = ref.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, INSERT, occurs data", () => {
    const abap = `
DATA: BEGIN OF it_undo OCCURS 0,
        data TYPE string,
      END OF it_undo.
INSERT it_undo INDEX 1.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, CAST target", () => {
    const abap = `
CLASS zcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS foo EXPORTING dat TYPE d.
ENDCLASS.

CLASS zcl IMPLEMENTATION.
  METHOD foo.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  DATA parameter_value TYPE REF TO data.
  zcl=>foo( IMPORTING dat = CAST d( parameter_value )->* ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("error, INSERT short", () => {
    const abap = `
DATA it_undo TYPE string.
INSERT it_undo INDEX 1.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal("INSERT target must be a table");
  });

  it("CAST on target side", () => {
    const abap = `
DATA ref TYPE REF TO object.
CAST zif_sdfsdfsd( ref )->id_draft = 2.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal("CAST, uknown type");
  });

  it("Table types, expect error", () => {
    const abap = `
TYPES ty1 TYPE STANDARD TABLE OF string WITH EMPTY KEY.
TYPES ty2 TYPE STANDARD TABLE OF xstring WITH EMPTY KEY.

CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS foo IMPORTING foo TYPE ty1.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD foo.
    DATA data TYPE ty2.
    foo( data ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal("Method parameter type not compatible");
  });

  it("TABLES definitions are hoisted", () => {
    const abap = `
FORM foo.
  TABLES t100.
ENDFORM.

FORM bar.
  SELECT SINGLE * FROM t100.
ENDFORM.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("no cascading syntax errors", () => {
    const abap = `
DATA foo TYPE i.

DATA BEGIN OF bar.
INCLUDE STRUCTURE foo.
DATA END OF bar.

CLEAR bar.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(1);
  });

  it("loop at nothing(dynpro table control?), no error expected", () => {
    const abap = `
LOOP.
ENDLOOP.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(0);
  });

  it("interfaces and me", () => {
    const abap = `
INTERFACE zif_otel_has_attributes.
  DATA attributes TYPE i.
ENDINTERFACE.

INTERFACE zif_otel_span_event.
  INTERFACES zif_otel_has_attributes.
ENDINTERFACE.

CLASS lcl_span_event DEFINITION.
  PUBLIC SECTION.
    INTERFACES zif_otel_span_event.
    METHODS constructor.
ENDCLASS.

CLASS lcl_span_event IMPLEMENTATION.
  METHOD constructor.
    CLEAR me->zif_otel_has_attributes~attributes.
    me->zif_otel_has_attributes~attributes = 2.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("magic selection screen variables", () => {
    const abap = `
SELECT-OPTIONS s_devc FOR tadir-devclass.
PARAMETERS p_size TYPE i DEFAULT 100 OBLIGATORY.

START-OF-SELECTION.
  %_s_devc_%_app_%-text = 'Hello'.
  %_p_size_%_app_%-text = 'World'.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("Title name too long", () => {
    const abap = `
SELECTION-SCREEN BEGIN OF BLOCK b1 WITH FRAME TITLE sc_text001.
SELECTION-SCREEN END OF BLOCK b1.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.contain("SELECTION-SCREEN name too long");
  });

  it("Variable not already defined", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    INTERFACES zif_not_found.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD zif_not_found~foo.
    DATA dat TYPE i.
  ENDMETHOD.

  METHOD zif_not_found~bar.
    DATA dat TYPE i.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    for (const issue of issues) {
      expect(issue.getMessage()).to.not.contain("already defined");
    }
  });

  it("READ TABLE, yea this is allowed", () => {
    const abap = `
DATA tab TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
DATA row LIKE LINE OF tab.

DATA: BEGIN OF e_row,
        field1 TYPE c LENGTH 10,
        field2 TYPE n LENGTH 20,
      END OF e_row.

READ TABLE tab INTO row INDEX e_row.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("Structure to int, ok", () => {
    const abap = `
DATA: BEGIN OF e_row,
        field1 TYPE c LENGTH 10,
        field2 TYPE n LENGTH 20,
      END OF e_row.
DATA int TYPE i.
int = e_row.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("select loop, fields", () => {
    const abap = `
DATA target TYPE voided.
DATA var TYPE i.
SELECT FROM voided FIELDS field1, field2 WHERE val = @var INTO CORRESPONDING FIELDS OF @target.

ENDSELECT.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("no undefined getAll", () => {
    const cls = `
class zcl_sdfsdf definition public final create public.
  public section.
ENDCLASS.
CLASS zcl_sdfsdf IMPLEMENTATION.
ENDCLASS.`;
    const def = `
CLASS lcl_foobar definition inheriting from zcl_foo final.
  PUBLIC SECTION.
ENDCLASS.`;
    const impl = `
CLASS lcl_foobar IMPLEMENTATION.
ENDCLASS.

data ref type ref to lcl_foobar.
ref->method( ).
write ref->attr.`;
    const issues = runMulti([
      {filename: "zcl_sdfsdf.clas.abap", contents: cls},
      {filename: "zcl_sdfsdf.clas.locals_def.abap", contents: def},
      {filename: "zcl_sdfsdf.clas.locals_imp.abap", contents: impl}]);
    for (const issue of issues) {
      expect(issue.getMessage()).to.not.contain("getAll");
    }
  });

  it("selection screen block name length okay", () => {
    const abap = `
SELECTION-SCREEN: BEGIN OF BLOCK b_selection___twenty,
TAB (30) t_number USER-COMMAND ordn,
TAB (30) t_select USER-COMMAND sele,
END OF BLOCK b_selection___twenty.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("selection screen block name length more than 20", () => {
    const abap = `
SELECTION-SCREEN: BEGIN OF BLOCK b_selection__too_long,
TAB (30) t_number USER-COMMAND ordn,
TAB (30) t_select USER-COMMAND sele,
END OF BLOCK b_selection__too_long.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.contain("too long");
  });

  it("selection screen tabbed block name length okay", () => {
    const abap = `
SELECTION-SCREEN: BEGIN OF TABBED BLOCK tb_selection__ok FOR 16 LINES,
TAB (30) t_number USER-COMMAND ordn,
TAB (30) t_select USER-COMMAND sele,
END OF BLOCK tb_selection__ok.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("selection screen tabbed block name length more than 30 (14+16)", () => {
    const abap = `
SELECTION-SCREEN: BEGIN OF TABBED BLOCK tb_selection__nok FOR 16 LINES,
TAB (30) t_number USER-COMMAND ordn,
TAB (30) t_select USER-COMMAND sele,
END OF BLOCK tb_selection__nok.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.contain("too long");
  });

  it("selection screen block name length more than 30", () => {
    const abap = `
DATA lv_tss TYPE fdsfds.
DATA cvfdsfds TYPE fdsfds.
SELECT SINGLE ( fieldname ) FROM voided
  WHERE tss = @lv_tss
  INTO @cvfdsfds.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("RAISE with MESSAGE CONV", () => {
    const abap = `
    DATA var TYPE string.
    RAISE EXCEPTION TYPE cx_something MESSAGE e074 WITH CONV char6( var ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it(".INCLUDE grouped", () => {
    const abap = `
REPORT zfoo.

DATA foo TYPE ztop.
WRITE foo-steps1.
WRITE foo-steps1-bar.`;
    const ztop = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_TABL" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD02V>
    <TABNAME>ZTOP</TABNAME>
    <DDLANGUAGE>E</DDLANGUAGE>
    <TABCLASS>INTTAB</TABCLASS>
    <LANGDEP>X</LANGDEP>
    <DDTEXT>top</DDTEXT>
    <EXCLASS>1</EXCLASS>
   </DD02V>
   <DD03P_TABLE>
    <DD03P>
     <FIELDNAME>.INCLU-1</FIELDNAME>
     <ADMINFIELD>0</ADMINFIELD>
     <PRECFIELD>ZSTEPS</PRECFIELD>
     <MASK>      S</MASK>
     <DDTEXT>char</DDTEXT>
     <COMPTYPE>S</COMPTYPE>
     <GROUPNAME>STEPS1</GROUPNAME>
    </DD03P>
   </DD03P_TABLE>
  </asx:values>
 </asx:abap>
</abapGit>`;
    const zsteps = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_TABL" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD02V>
    <TABNAME>ZSTEPS</TABNAME>
    <DDLANGUAGE>E</DDLANGUAGE>
    <TABCLASS>INTTAB</TABCLASS>
    <DDTEXT>char</DDTEXT>
    <EXCLASS>1</EXCLASS>
   </DD02V>
   <DD03P_TABLE>
    <DD03P>
     <FIELDNAME>FOO</FIELDNAME>
     <ADMINFIELD>0</ADMINFIELD>
     <INTTYPE>C</INTTYPE>
     <INTLEN>000002</INTLEN>
     <DATATYPE>CHAR</DATATYPE>
     <LENG>000001</LENG>
     <MASK>  CHAR</MASK>
    </DD03P>
    <DD03P>
     <FIELDNAME>BAR</FIELDNAME>
     <ADMINFIELD>0</ADMINFIELD>
     <INTTYPE>C</INTTYPE>
     <INTLEN>000002</INTLEN>
     <DATATYPE>CHAR</DATATYPE>
     <LENG>000001</LENG>
     <MASK>  CHAR</MASK>
    </DD03P>
   </DD03P_TABLE>
  </asx:values>
 </asx:abap>
</abapGit>`;
    const issues = runMulti([
      {filename: "ztop.tabl.xml", contents: ztop},
      {filename: "zsteps.tabl.xml", contents: zsteps},
      {filename: "zfoo.prog.abap", contents: abap}]);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it(".INCLUDE grouped, two times", () => {
    const abap = `
REPORT zfoo.

DATA foo TYPE ztop.
WRITE foo-steps1.
WRITE foo-steps1-bar.`;
    const ztop = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_TABL" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD02V>
    <TABNAME>ZTOP</TABNAME>
    <DDLANGUAGE>E</DDLANGUAGE>
    <TABCLASS>INTTAB</TABCLASS>
    <LANGDEP>X</LANGDEP>
    <DDTEXT>top</DDTEXT>
    <EXCLASS>1</EXCLASS>
   </DD02V>
   <DD03P_TABLE>
    <DD03P>
     <FIELDNAME>.INCLU-1</FIELDNAME>
     <ADMINFIELD>0</ADMINFIELD>
     <PRECFIELD>ZSTEPS</PRECFIELD>
     <MASK>      S</MASK>
     <DDTEXT>char</DDTEXT>
     <COMPTYPE>S</COMPTYPE>
     <GROUPNAME>STEPS1</GROUPNAME>
    </DD03P>
    <DD03P>
     <FIELDNAME>.INCLU-2</FIELDNAME>
     <ADMINFIELD>0</ADMINFIELD>
     <PRECFIELD>ZSTEPS</PRECFIELD>
     <MASK>      S</MASK>
     <DDTEXT>char</DDTEXT>
     <COMPTYPE>S</COMPTYPE>
     <GROUPNAME>STEPS2</GROUPNAME>
    </DD03P>
   </DD03P_TABLE>
  </asx:values>
 </asx:abap>
</abapGit>`;
    const zsteps = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_TABL" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD02V>
    <TABNAME>ZSTEPS</TABNAME>
    <DDLANGUAGE>E</DDLANGUAGE>
    <TABCLASS>INTTAB</TABCLASS>
    <DDTEXT>char</DDTEXT>
    <EXCLASS>1</EXCLASS>
   </DD02V>
   <DD03P_TABLE>
    <DD03P>
     <FIELDNAME>FOO</FIELDNAME>
     <ADMINFIELD>0</ADMINFIELD>
     <INTTYPE>C</INTTYPE>
     <INTLEN>000002</INTLEN>
     <DATATYPE>CHAR</DATATYPE>
     <LENG>000001</LENG>
     <MASK>  CHAR</MASK>
    </DD03P>
    <DD03P>
     <FIELDNAME>BAR</FIELDNAME>
     <ADMINFIELD>0</ADMINFIELD>
     <INTTYPE>C</INTTYPE>
     <INTLEN>000002</INTLEN>
     <DATATYPE>CHAR</DATATYPE>
     <LENG>000001</LENG>
     <MASK>  CHAR</MASK>
    </DD03P>
   </DD03P_TABLE>
  </asx:values>
 </asx:abap>
</abapGit>`;
    const issues = runMulti([
      {filename: "ztop.tabl.xml", contents: ztop},
      {filename: "zsteps.tabl.xml", contents: zsteps},
      {filename: "zfoo.prog.abap", contents: abap}]);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("Parameters length", () => {
    const abap = `
DATA scr(4) TYPE c.
PARAMETERS p_table(4) TYPE c OBLIGATORY DEFAULT 'AAAA'.
CONCATENATE '1' p_table+1(3) INTO scr.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("INCLUDE header lined table", () => {
    const abap = `
DATA: BEGIN OF itab OCCURS 0,
        field TYPE c LENGTH 2,
      END OF itab.

DATA: BEGIN OF foobar OCCURS 0.
        INCLUDE STRUCTURE itab.
DATA: moo TYPE c LENGTH 10,
      END OF foobar.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("strict mode must escape variables", () => {
    const abap = `
TYPES: BEGIN OF type,
         objtype TYPE c LENGTH 10,
         objname TYPE c LENGTH 10,
       END OF type.
DATA obj TYPE type.
DATA package TYPE tadir-devclass.

START-OF-SELECTION.
  SELECT SINGLE devclass
    FROM tadir
    WHERE object = obj-objtype AND obj_name = obj-objname
    INTO package.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.contain("must be escaped with @ in strict mode");
  });

  it("strict mode, field list without commas", () => {
    const abap = `
DATA object TYPE tadir-object.
DATA rows TYPE STANDARD TABLE OF tadir WITH DEFAULT KEY.

START-OF-SELECTION.
  SELECT devclass obj_name FROM tadir WHERE object = @object INTO CORRESPONDING FIELDS OF TABLE @rows.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0]?.getMessage()).to.equal(`SELECT: the elements of the list must be separated by commas in strict mode`);
  });

  it("strict mode, SELECT SINGLE field list without commas, INTO before WHERE", () => {
    const abap = `
DATA object TYPE tadir-object.
DATA rows TYPE STANDARD TABLE OF tadir WITH DEFAULT KEY.

DATA row TYPE tadir.

START-OF-SELECTION.
  SELECT SINGLE devclass obj_name FROM tadir INTO CORRESPONDING FIELDS OF @row WHERE object = @object.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0]?.getMessage()).to.equal(`SELECT: the elements of the list must be separated by commas in strict mode`);
  });

  it("strict mode, ORDER BY without commas", () => {
    const abap = `
DATA object TYPE tadir-object.
DATA rows TYPE STANDARD TABLE OF tadir WITH DEFAULT KEY.

START-OF-SELECTION.
  SELECT devclass, obj_name FROM tadir WHERE object = @object ORDER BY devclass obj_name INTO CORRESPONDING FIELDS OF TABLE @rows.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0]?.getMessage()).to.equal(`ORDER BY: the elements of the list must be separated by commas in strict mode`);
  });

  it("strict mode, GROUP BY without commas", () => {
    const abap = `
DATA object TYPE tadir-object.
DATA rows TYPE STANDARD TABLE OF tadir WITH DEFAULT KEY.

START-OF-SELECTION.
  SELECT devclass, obj_name FROM tadir WHERE object = @object GROUP BY devclass obj_name INTO CORRESPONDING FIELDS OF TABLE @rows.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0]?.getMessage()).to.equal(`GROUP BY: the elements of the list must be separated by commas in strict mode`);
  });

  it("strict mode, lists with commas, ok", () => {
    const abap = `
DATA object TYPE tadir-object.
DATA rows TYPE STANDARD TABLE OF tadir WITH DEFAULT KEY.

START-OF-SELECTION.
  SELECT devclass, obj_name FROM tadir WHERE object = @object GROUP BY devclass, obj_name ORDER BY devclass, obj_name
    INTO CORRESPONDING FIELDS OF TABLE @rows.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(0);
  });

  it("strict mode, one element lists, ok", () => {
    const abap = `
DATA object TYPE tadir-object.
DATA rows TYPE STANDARD TABLE OF tadir WITH DEFAULT KEY.

START-OF-SELECTION.
  SELECT devclass FROM tadir WHERE object = @object GROUP BY devclass ORDER BY devclass INTO CORRESPONDING FIELDS OF TABLE @rows.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(0);
  });

  it("strict mode, ORDER BY PRIMARY KEY and SELECT *, ok", () => {
    const abap = `
DATA object TYPE tadir-object.
DATA rows TYPE STANDARD TABLE OF tadir WITH DEFAULT KEY.

START-OF-SELECTION.
  SELECT * FROM tadir WHERE object = @object ORDER BY PRIMARY KEY INTO TABLE @rows.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(0);
  });

  it("not strict, lists without commas, ok", () => {
    const abap = `
DATA object TYPE tadir-object.
DATA rows TYPE STANDARD TABLE OF tadir WITH DEFAULT KEY.

START-OF-SELECTION.
  SELECT devclass obj_name FROM tadir
    INTO CORRESPONDING FIELDS OF TABLE rows WHERE object = object GROUP BY devclass obj_name ORDER BY devclass obj_name.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(0);
  });

  it("strict mode must escape INTO target, #3578", () => {
    const abap = `
DATA object TYPE tadir-object.
DATA package TYPE tadir-devclass.

START-OF-SELECTION.
  SELECT SINGLE devclass
    FROM tadir
    WHERE object = @object
    INTO package.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0]?.getMessage()).to.equal(`SELECT: "package" must be escaped with @ in strict mode`);
  });

  it("strict mode must escape INTO target, INTO before WHERE", () => {
    const abap = `
DATA object TYPE tadir-object.
DATA package TYPE tadir-devclass.

START-OF-SELECTION.
  SELECT SINGLE devclass FROM tadir INTO package WHERE object = @object.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0]?.getMessage()).to.equal(`SELECT: "package" must be escaped with @ in strict mode`);
  });

  it("strict mode must escape INTO list targets", () => {
    const abap = `
DATA object TYPE tadir-object.
DATA package TYPE tadir-devclass.
DATA name TYPE tadir-obj_name.

START-OF-SELECTION.
  SELECT SINGLE devclass, obj_name FROM tadir WHERE object = @object INTO (@package, name).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0]?.getMessage()).to.equal(`SELECT: "name" must be escaped with @ in strict mode`);
  });

  it("strict mode must escape APPENDING TABLE target", () => {
    const abap = `
DATA object TYPE tadir-object.
DATA packages TYPE STANDARD TABLE OF tadir-devclass WITH DEFAULT KEY.

START-OF-SELECTION.
  SELECT devclass FROM tadir WHERE object = @object APPENDING TABLE packages.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0]?.getMessage()).to.equal(`SELECT: "packages" must be escaped with @ in strict mode`);
  });

  it("escaped INTO target makes strict mode, WHERE source must be escaped", () => {
    const abap = `
DATA object TYPE tadir-object.
DATA package TYPE tadir-devclass.

START-OF-SELECTION.
  SELECT SINGLE devclass FROM tadir INTO @package WHERE object = object.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0]?.getMessage()).to.equal(`SELECT: "object" must be escaped with @ in strict mode`);
  });

  it("strict mode, all escaped, no issues", () => {
    const abap = `
DATA object TYPE tadir-object.
DATA package TYPE tadir-devclass.
DATA name TYPE tadir-obj_name.
DATA packages TYPE STANDARD TABLE OF tadir-devclass WITH DEFAULT KEY.

START-OF-SELECTION.
  SELECT SINGLE devclass FROM tadir WHERE object = @object INTO @package.
  SELECT SINGLE devclass, obj_name FROM tadir WHERE object = @object INTO (@package, @name).
  SELECT devclass FROM tadir WHERE object = @object APPENDING TABLE @packages.
  SELECT SINGLE devclass FROM tadir WHERE object = @object INTO @DATA(inline).
  SELECT devclass FROM tadir WHERE object = @object INTO TABLE @DATA(inline_tab).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(0);
  });

  it("not strict mode, nothing escaped, no issues", () => {
    const abap = `
DATA object TYPE tadir-object.
DATA package TYPE tadir-devclass.
DATA name TYPE tadir-obj_name.

START-OF-SELECTION.
  SELECT SINGLE devclass FROM tadir INTO package WHERE object = object.
  SELECT SINGLE devclass obj_name FROM tadir INTO (package, name) WHERE object = object.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(0);
  });

  it("type not compatible, char 40 to xstring", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS foo IMPORTING bar TYPE xstring.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD foo.
    DATA var TYPE c LENGTH 40.
    foo( var ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.contain("Method parameter type not compatible");
  });

  it("type compatible, char 40 to xstring, constant", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS foo IMPORTING bar TYPE xstring.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD foo.
    foo( 'AAAA' ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("strict mode must escape variables, constants", () => {
    const abap = `
TYPES: BEGIN OF type,
         objtype TYPE c LENGTH 10,
         objname TYPE c LENGTH 10,
       END OF type.
DATA obj TYPE type.
DATA package TYPE tadir-devclass.

START-OF-SELECTION.
  SELECT SINGLE devclass
    FROM tadir
    WHERE object = 'SDF' AND obj_name = 'SDF'
    INTO @package.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("dont cascade the unknown error", () => {
    const abap = `
DATA files TYPE zunknown.
LOOP AT files ASSIGNING FIELD-SYMBOL(<file>).
  WRITE <file>-name.
ENDLOOP.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0]?.getMessage()).to.contain("Loop, not a table type");
  });

  it("refs and cond i", () => {
    const abap = `
DATA(int) = 2.
DATA(int_ref) = COND #( WHEN 1 = 2 THEN REF i( int ) ELSE REF i( int ) ).
int_ref->* = 3.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("REF and type", () => {
    const abap = `
DATA foo TYPE i.
DATA ref TYPE REF TO i.
ref = REF #( foo ).
WRITE ref->*.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("charlike structure vs simple", () => {
    const abap = `
REPORT zfoo.

CLASS lcl_test DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS calc
      IMPORTING
        !iv_input TYPE simple.
ENDCLASS.

CLASS lcl_test IMPLEMENTATION.
  METHOD calc.
    ASSERT 0 = 0.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.

  DATA:
    BEGIN OF struct,
      a TYPE c LENGTH 1,
      b TYPE c LENGTH 3,
    END OF struct.

  lcl_test=>calc( struct ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("charlike structure vs simple", () => {
    const abap = `
    DATA ta TYPE voided.
    select foo bar up to 3 rows
       into (ta-foo, ta-bar) from voided
        where moo = 'VALUE'.
    endselect.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, strict mode in macro", () => {
    const abap = `
DATA ta   TYPE voided.
DATA stru TYPE voided.

DEFINE _macro.
  select val1 val2 up to 3 rows
      into (ta-val1, ta-val2) from mooo
      where field1 = stru-sdf and
            field2 = stru-sdfds.
  endselect.
END-OF-DEFINITION.

START-OF-SELECTION.
  _macro.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("SELECT loop, fields ok", () => {
    const abap = `
FIELD-SYMBOLS <foo> TYPE voided.
FIELD-SYMBOLS <mooo> TYPE voided.

SELECT SUM( labst )
    INTO <foo>-labst UP TO 1 ROWS
    FROM mard
    WHERE matnr = <mooo>-matnr
      AND werks = <mooo>-werks
      AND lgort = <mooo>-lgpro
    GROUP BY matnr.
ENDSELECT.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("infer inside cond infer", () => {
    const abap = `
CLASS lcl DEFINITION.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
ENDCLASS.

DATA buffer TYPE REF TO lcl.
buffer = COND #( WHEN buffer IS BOUND THEN buffer ELSE NEW #( ) ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("the destructor is special somehow", () => {
    const abap = `
CLASS lcl_sup DEFINITION.
  PUBLIC SECTION.
    METHODS destructor.
ENDCLASS.

CLASS lcl_sup IMPLEMENTATION.
  METHOD destructor.
  ENDMETHOD.
ENDCLASS.

CLASS lcl DEFINITION INHERITING FROM lcl_sup.
  PUBLIC SECTION.
    METHODS destructor.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD destructor.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("method parameters, only one error expected", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS method_name
      IMPORTING
        first TYPE any
        second TYPE any.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD method_name.
  ENDMETHOD.
ENDCLASS.

FORM foo.
  lcl=>method_name( EXPORTING first = 1 third = 2 second = 2 ).
ENDFORM.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(1);
  });

  it.skip("return type doesnt match importing", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    TYPES ty_val TYPE c LENGTH 4.
    METHODS ret RETURNING VALUE(sdf) TYPE string.
    METHODS imp IMPORTING foo TYPE ty_val.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD ret.
  ENDMETHOD.
  METHOD imp.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  DATA lo TYPE REF TO lcl.
  lo->imp( lo->ret( ) ).`;
    const issues = runProgram(abap);
    expect(issues[0].getMessage()).to.include("not compatible");
  });

  it("structure into string not compatible", () => {
    const abap = `
DATA lv_text TYPE string.
DATA: BEGIN OF stru,
        bar TYPE string,
      END OF stru.
lv_text = stru.`;
    const issues = runProgram(abap);
    expect(issues[0].getMessage()).to.include("Incompatible types");
  });

  it("basic DATA COMMON PART", () => {
    const abap = `
DATA BEGIN OF COMMON PART hello.
DATA bar TYPE i.
DATA END OF COMMON PART hello.

WRITE bar.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("basic DATA COMMON PART, constants", () => {
    const abap = `
DATA BEGIN OF COMMON PART zsdf.
CONSTANTS yes TYPE c LENGTH 1 VALUE 'X'.
DATA END OF COMMON PART zsdf.

WRITE / yes.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("read with header line is okay", () => {
    const abap = `
DATA: BEGIN OF tab OCCURS 0,
        id  TYPE c LENGTH 1,
        key TYPE c LENGTH 10,
      END OF tab.

tab-id  = 'S'.
tab-key = 'SDF'.
READ TABLE tab WITH KEY tab.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("table convert remove header and change key", () => {
    const abap = `
TYPES: BEGIN OF ty,
         field1 TYPE c LENGTH 2,
         field2 TYPE i,
       END OF ty.

TYPES ty_empty TYPE STANDARD TABLE OF ty WITH EMPTY KEY.

CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS run IMPORTING input TYPE ty_empty.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD run.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  DATA def TYPE STANDARD TABLE OF ty WITH DEFAULT KEY WITH HEADER LINE.
  lcl=>run( CONV #( def[] ) ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, it has header line", () => {
    const abap = `
DATA foo TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
DATA lt_tab LIKE foo WITH HEADER LINE.
LOOP AT lt_tab.
ENDLOOP.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("number of fields okay", () => {
    const abap = `
DATA w_vkorg TYPE voided.
DATA w_vtext TYPE voided.
SELECT vkorg vtext FROM tvkot
  INTO (w_vkorg, w_vtext)
  WHERE vkorg IN ( SELECT foo FROM voided ).
ENDSELECT.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("class method name too long", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS very_veryvery_veryvery_veryvery_veryvery_veryvery_veryvery_veryvery_very.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD very_veryvery_veryvery_veryvery_veryvery_veryvery_veryvery_veryvery_very.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.include(" too long");
  });

  it("interface method name too long", () => {
    const abap = `
INTERFACE lif.
  METHODS very_veryvery_veryvery_veryvery_veryvery_veryvery_veryvery_veryvery_very.
ENDINTERFACE.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.include(" too long");
  });

  it("select count FIELDS without into", () => {
    const abap = `
SELECT FROM voided FIELDS COUNT(*).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("specific type deference, okay", () => {
    const abap = `
TYPES ty_char TYPE c LENGTH 2.
DATA lo_data TYPE REF TO ty_char.
DATA lv_buffer TYPE c LENGTH 2.
CONCATENATE lv_buffer '' INTO lv_buffer SEPARATED BY lo_data->* IN CHARACTER MODE.`;
    const issues = runProgram(abap, [], Release.v702);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("generic dereference not possible until 756", () => {
    const abap = `
DATA lo_data TYPE REF TO data.
DATA lv_buffer TYPE c LENGTH 2.
CONCATENATE lv_buffer '' INTO lv_buffer SEPARATED BY lo_data->* IN CHARACTER MODE.`;
    const issues = runProgram(abap, [], Release.v740sp05);
    expect(issues[0]?.getMessage()).to.include("A generic reference cannot be dereferenced");
  });

  it("generic dereference not possible until 756, another", () => {
    const abap = `
DATA mr_service_binding TYPE REF TO data.
FIELD-SYMBOLS <lv_field> TYPE any.
ASSIGN COMPONENT 'PUBLISHED' OF STRUCTURE mr_service_binding->* TO <lv_field>.`;
    const issues = runProgram(abap, [], Release.v740sp05);
    expect(issues[0]?.getMessage()).to.include("A generic reference cannot be dereferenced");
  });

  it("hashed table expect error", () => {
    const abap = `
TYPES: BEGIN OF ty,
         field1 TYPE i,
         field2 TYPE i,
       END OF ty.
DATA lt_hashed TYPE HASHED TABLE OF ty WITH UNIQUE KEY field1.
DATA row LIKE LINE OF lt_hashed.
INSERT row INTO lt_hashed.`;
    const issues = runProgram(abap, [], Release.v740sp05);
    expect(issues[0]?.getMessage()).to.include("Implicit or explicit index operation on hashed table is not possible");
  });

  it("hashed table, okay INTO TABLE", () => {
    const abap = `
TYPES: BEGIN OF ty,
         field1 TYPE i,
         field2 TYPE i,
       END OF ty.
DATA lt_hashed TYPE HASHED TABLE OF ty WITH UNIQUE KEY field1.
DATA row LIKE LINE OF lt_hashed.
INSERT row INTO TABLE lt_hashed.`;
    const issues = runProgram(abap, [], Release.v740sp05);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("generic dereference ok on 756 and cloud", () => {
    const abap = `
DATA lo_data TYPE REF TO data.
DATA lv_buffer TYPE c LENGTH 2.
CONCATENATE lv_buffer '' INTO lv_buffer SEPARATED BY lo_data->* IN CHARACTER MODE.`;
    let issues = runProgram(abap, [], Release.v756);
    expect(issues[0]?.getMessage()).to.equal(undefined);

    issues = runProgram(abap, [], Release.Newest, undefined, LanguageVersion.Cloud);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("Generic in ASSIGN okay in all versions", () => {
    const abap = `
DATA lr_context TYPE REF TO data.
FIELD-SYMBOLS <lg_context> TYPE any.
ASSIGN lr_context->* TO <lg_context>.`;
    const issues = runProgram(abap, [], Release.v702);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("SELECT SINGLE inline", () => {
    const abap = `
SELECT SINGLE field1 FROM ztab INTO @DATA(val).
WRITE / val.`;
    const issues = runMulti([
      {filename: "ztab.tabl.xml", contents: ztab},
      {filename: "zfoobar.prog.abap", contents: abap},
    ]);
    expect(issues.length).to.equals(0);
  });

  it("SELECT inline looped", () => {
    const abap = `
SELECT * FROM ztab INTO @DATA(data).
ENDSELECT.
WRITE / data-field1.`;
    const issues = runMulti([
      {filename: "ztab.tabl.xml", contents: ztab},
      {filename: "zfoobar.prog.abap", contents: abap},
    ]);
    expect(issues.length).to.equals(0);
  });

  it("SELECT inline, FIELDS undstructured", () => {
    const abap = `
SELECT SINGLE FROM ztab FIELDS field1 WHERE value1 = 'E' INTO @DATA(fld).
WRITE / fld.`;
    const issues = runMulti([
      {filename: "ztab.tabl.xml", contents: ztab},
      {filename: "zfoobar.prog.abap", contents: abap},
    ]);
    expect(issues.length).to.equals(0);
  });

  it("RENAMING WITH SUFFIX, monday tuesday wednesday", () => {
    const abap = `
TYPES: BEGIN OF t_day,
             string TYPE string,
       END OF t_day.

DATA BEGIN OF week.
  INCLUDE TYPE t_day AS monday    RENAMING WITH SUFFIX _mon.
  INCLUDE TYPE t_day AS tuesday   RENAMING WITH SUFFIX _tue.
  INCLUDE TYPE t_day AS wednesday RENAMING WITH SUFFIX _wed.
DATA END OF week.

WRITE / week-string_mon.
WRITE / week-monday-string.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("DATA include type voided", () => {
    const abap = `
DATA BEGIN OF week.
  INCLUDE TYPE voided.
DATA END OF week.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equals(undefined);
  });

  it("table expression, bar not part of structure", () => {
    const abap = `
TYPES: BEGIN OF ty,
         foo TYPE i,
       END OF ty.
DATA result TYPE STANDARD TABLE OF ty WITH DEFAULT KEY.
DATA(res) = result[ bar = 2 ].`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.contain("bar");
  });

  it("FILTER with infer field", () => {
    const abap = `
FORM run.
  TYPES: BEGIN OF ty,
           field TYPE c LENGTH 10,
         END OF ty.
  DATA original TYPE SORTED TABLE OF ty WITH NON-UNIQUE KEY field.
  INSERT VALUE #( ) INTO TABLE original.
  INSERT VALUE #( field = '1' ) INTO TABLE original.
  DATA(filtered) = FILTER #( original WHERE field <> CONV #( space ) ).
  WRITE / lines( filtered ).
ENDFORM.

START-OF-SELECTION.
  PERFORM run.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("FILTER, EXCEPT IN", () => {
    const abap = `
TYPES: BEGIN OF ty,
         field1 TYPE c LENGTH 4,
       END OF ty.
DATA et_list TYPE SORTED TABLE OF ty WITH UNIQUE KEY field1.
DATA lt_exclude LIKE et_list.
et_list = FILTER #( et_list EXCEPT IN lt_exclude WHERE field1 = field1 ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("FILTER IN resolves WHERE operands against different row types", () => {
    const abap = `
TYPES: BEGIN OF input_row,
         input_key TYPE i,
       END OF input_row,
       BEGIN OF filter_row,
         filter_key TYPE i,
       END OF filter_row.
DATA input TYPE SORTED TABLE OF input_row WITH UNIQUE KEY input_key.
DATA filter TYPE SORTED TABLE OF filter_row WITH UNIQUE KEY filter_key.
DATA(result) = FILTER #( input IN filter WHERE input_key = filter_key ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("FILTER EXCEPT IN validates WHERE conditions", () => {
    const abap = `
TYPES: BEGIN OF input_row,
         input_key TYPE i,
       END OF input_row,
       BEGIN OF filter_row,
         filter_key TYPE i,
       END OF filter_row.
DATA input TYPE SORTED TABLE OF input_row WITH UNIQUE KEY input_key.
DATA filter TYPE SORTED TABLE OF filter_row WITH UNIQUE KEY filter_key.
DATA(result) = FILTER #( input EXCEPT IN filter WHERE input_key = unknown_filter_key ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.contain("unknown_filter_key");
  });

  it("FILTER, EXCEPT behind USING KEY", () => {
    const abap = `
TYPES: BEGIN OF ty_row,
         a TYPE c LENGTH 1,
         n TYPE i,
       END OF ty_row.
DATA t TYPE SORTED TABLE OF ty_row WITH NON-UNIQUE KEY a.
DATA w TYPE SORTED TABLE OF ty_row WITH NON-UNIQUE KEY a.
DATA(u) = FILTER #( t USING KEY primary_key EXCEPT WHERE a = 'b' ).
DATA(v) = FILTER #( t USING KEY primary_key EXCEPT IN w WHERE a = a ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  const filterDeclarations = `
TYPES: BEGIN OF ty_row,
         a TYPE c LENGTH 1,
         b TYPE c LENGTH 1,
         n TYPE i,
         l TYPE c LENGTH 10,
       END OF ty_row.
TYPES: BEGIN OF ty_by,
         x TYPE c LENGTH 1,
         y TYPE c LENGTH 2,
       END OF ty_by.
DATA t TYPE SORTED TABLE OF ty_row WITH NON-UNIQUE KEY a b.
DATA h TYPE HASHED TABLE OF ty_row WITH UNIQUE KEY a.
DATA h2 TYPE HASHED TABLE OF ty_row WITH UNIQUE KEY a b.
DATA s TYPE STANDARD TABLE OF ty_row WITH EMPTY KEY.
DATA w TYPE SORTED TABLE OF ty_by WITH NON-UNIQUE KEY x.
DATA hw TYPE HASHED TABLE OF ty_by WITH UNIQUE KEY x.
DATA wy TYPE SORTED TABLE OF ty_by WITH NON-UNIQUE KEY y.
DATA sw TYPE STANDARD TABLE OF ty_by WITH EMPTY KEY WITH NON-UNIQUE SORTED KEY k COMPONENTS x.
DATA ti TYPE SORTED TABLE OF i WITH NON-UNIQUE KEY table_line.
DATA tn TYPE SORTED TABLE OF ty_row WITH NON-UNIQUE KEY n.
DATA tl TYPE SORTED TABLE OF ty_row WITH NON-UNIQUE KEY l.
DATA sec TYPE STANDARD TABLE OF ty_row WITH EMPTY KEY WITH NON-UNIQUE SORTED KEY k COMPONENTS b a.
DATA c1 TYPE c LENGTH 1.
CONSTANTS co TYPE c LENGTH 1 VALUE 'x'.
DATA r TYPE REF TO ty_row.
DATA sl TYPE SORTED TABLE OF ty_row WITH NON-UNIQUE KEY table_line.
DATA wi TYPE STANDARD TABLE OF i WITH EMPTY KEY.
DATA ws TYPE STANDARD TABLE OF ty_by WITH EMPTY KEY.`;

  it("FILTER, conditions made of comparisons with the key, joined by AND", () => {
    const abap = filterDeclarations + `
DATA(p1) = FILTER #( t WHERE a = 'b' ).
DATA(p2) = FILTER #( t WHERE b = 'x' AND a = 'y' ).
DATA(p3) = FILTER #( t WHERE a < 'b' ).
DATA(p4) = FILTER #( t WHERE a = 'b' AND b > 'c' ).
DATA(p5) = FILTER #( t WHERE a > 'b' AND b = 'c' ).
DATA(p6) = FILTER #( t WHERE a IS INITIAL ).
DATA(p7) = FILTER #( t WHERE a IS NOT INITIAL AND b <> 'c' ).
DATA(p8) = FILTER #( h WHERE a = 'b' ).
DATA(p9) = FILTER #( t IN w WHERE a = x ).
DATA(p10) = FILTER #( t IN w WHERE a <> x ).
DATA(p11) = FILTER #( ti WHERE table_line = 1 ).
DATA(p12) = FILTER #( tn WHERE n = 1 ).
DATA(p13) = FILTER #( sec USING KEY k WHERE b = 'x' ).
DATA(p14) = FILTER #( t WHERE a = c1 ).
DATA(p15) = FILTER #( t WHERE a EQ 'b' AND b GE 'c' ).
DATA(p16) = FILTER #( t EXCEPT WHERE a = 'b' ).
DATA(p17) = FILTER #( h2 WHERE b = 'c' AND a = 'b' ).
DATA(p18) = FILTER #( s IN w WHERE a = x ).
DATA(p19) = FILTER #( s IN hw WHERE b = x ).
DATA(p20) = FILTER #( t IN sw USING KEY k WHERE a = x ).
DATA(p21) = FILTER #( h WHERE a IS INITIAL ).
DATA(p22) = FILTER #( h WHERE a EQ 'x' ).
DATA(p23) = FILTER #( t WHERE a = co ).
DATA(p24) = FILTER #( t WHERE a = r->a ).
DATA(p25) = FILTER #( tl WHERE l = CONV #( 'x' ) ).
DATA(p26) = FILTER #( ti USING KEY primary_key IN wi WHERE table_line = table_line ).
DATA(p27) = FILTER #( t USING KEY primary_key IN ws WHERE a = x ).
DATA(p28) = FILTER #( sec USING KEY k IN ws WHERE b >= x ).
DATA(p29) = FILTER #( sl WHERE a = 'b' ).
DATA(p30) = FILTER #( sl WHERE a = 'b' AND b = 'c' AND n = 1 ).
DATA(p31) = FILTER #( sl USING KEY primary_key IN ws WHERE a = x ).
DATA(p32) = FILTER #( sec USING KEY k EXCEPT IN ws WHERE b = x ).
DATA(p33) = FILTER #( t EXCEPT IN sw USING KEY k WHERE a = x ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  for (const code of [
    `DATA(u) = FILTER #( t WHERE a = 'b' OR a = 'c' ).`,
    `DATA(u) = FILTER #( t WHERE NOT a = 'b' ).`,
    `DATA(u) = FILTER #( t WHERE ( a = 'b' ) ).`,
    `DATA(u) = FILTER #( t WHERE a BETWEEN 'a' AND 'b' ).`,
    `DATA(u) = FILTER #( t WHERE a CP 'b*' ).`,
    `DATA(u) = FILTER #( t IN w WHERE a IS INITIAL ).`,
    `DATA(u) = FILTER #( t WHERE n = 1 ).`,
    `DATA(u) = FILTER #( t WHERE b = 'x' ).`,
    `DATA(u) = FILTER #( t WHERE a = 'b' AND a = 'c' ).`,
    `DATA(u) = FILTER #( t WHERE a = 'x' AND a IS NOT INITIAL ).`,
    `DATA(u) = FILTER #( h WHERE a > 'b' ).`,
    `DATA(u) = FILTER #( h WHERE a IS NOT INITIAL ).`,
    `DATA(u) = FILTER #( h2 WHERE a = 'b' ).`,
    `DATA(u) = FILTER #( s IN hw WHERE b <> x ).`,
    `DATA(u) = FILTER #( s WHERE a = 'b' ).`,
    `DATA(u) = FILTER #( s IN s WHERE a = a ).`,
    `DATA(u) = FILTER #( t IN sw WHERE a = x ).`,
    `DATA(u) = FILTER #( t WHERE a = 'ab' ).`,
    `DATA(u) = FILTER #( tl WHERE l = 'x' ).`,
    `DATA(u) = FILTER #( tn WHERE n = '1' ).`,
    `DATA(u) = FILTER #( t WHERE a = 1 ).`,
    `DATA(u) = FILTER #( t WHERE a = \`x\` ).`,
    `DATA(u) = FILTER #( tn WHERE n = c1 ).`,
    `DATA(u) = FILTER #( t IN wy WHERE a = y ).`,
    `DATA(u) = FILTER #( s USING KEY primary_key IN ws WHERE a = x ).`,
    `DATA(u) = FILTER #( sec USING KEY k IN ws WHERE a = x ).`,
    `DATA(u) = FILTER #( sl WHERE b = 'b' ).`,
    `DATA(u) = FILTER #( sl USING KEY primary_key IN ws WHERE b = x ).`,
    `DATA(u) = FILTER #( sec USING KEY k IN sw USING KEY k WHERE b = x ).`,
    `DATA(u) = FILTER #( t USING KEY primary_key EXCEPT IN w USING KEY primary_key WHERE a = x ).`,
  ]) {
    it(`FILTER, condition not possible, ${code}`, () => {
      const issues = runProgram(filterDeclarations + "\n" + code);
      expect(issues.length).to.equal(1);
      expect(issues[0].getMessage()).to.contain("FILTER");
    });
  }

  const filterStructuredKey = `
TYPES: BEGIN OF ty_i,
         x TYPE c LENGTH 1,
         y TYPE c LENGTH 1,
       END OF ty_i.
TYPES: BEGIN OF ty_s,
         a TYPE c LENGTH 1,
         b TYPE i,
       END OF ty_s.
TYPES: BEGIN OF ty_n,
         a TYPE c LENGTH 1,
         n TYPE ty_i,
       END OF ty_n.
TYPES: BEGIN OF ty_row,
         k TYPE c LENGTH 2,
         s TYPE ty_s,
       END OF ty_row.
TYPES: BEGIN OF ty_nrow,
         k TYPE c LENGTH 2,
         s TYPE ty_n,
       END OF ty_nrow.
DATA t TYPE STANDARD TABLE OF ty_row WITH EMPTY KEY WITH NON-UNIQUE SORTED KEY s COMPONENTS s.
DATA tk TYPE STANDARD TABLE OF ty_row WITH EMPTY KEY WITH NON-UNIQUE SORTED KEY s COMPONENTS s k.
DATA ta TYPE STANDARD TABLE OF ty_row WITH EMPTY KEY WITH NON-UNIQUE SORTED KEY s COMPONENTS s-a s-b.
DATA t1 TYPE STANDARD TABLE OF ty_row WITH EMPTY KEY WITH NON-UNIQUE SORTED KEY s COMPONENTS s-a.
DATA h TYPE STANDARD TABLE OF ty_row WITH EMPTY KEY WITH UNIQUE HASHED KEY s COMPONENTS s.
DATA tn TYPE STANDARD TABLE OF ty_nrow WITH EMPTY KEY WITH NON-UNIQUE SORTED KEY s COMPONENTS s.
DATA hn TYPE STANDARD TABLE OF ty_nrow WITH EMPTY KEY WITH UNIQUE HASHED KEY s COMPONENTS s.
DATA f TYPE STANDARD TABLE OF ty_s WITH EMPTY KEY.
DATA w TYPE ty_s.
DATA wi TYPE ty_i.`;

  it("FILTER, WHERE with the components of a structured key component", () => {
    const abap = filterStructuredKey + `
DATA(p1) = FILTER #( t USING KEY s WHERE s-a = 'b' ).
DATA(p2) = FILTER #( t USING KEY s WHERE s = w ).
DATA(p3) = FILTER #( h USING KEY s WHERE s-a = 'b' AND s-b = 1 ).
DATA(p4) = FILTER #( tk USING KEY s WHERE s-b = 1 AND s-a = 'x' AND k = 'bb' ).
DATA(p5) = FILTER #( tk USING KEY s WHERE s = w AND k = 'bb' ).
DATA(p6) = FILTER #( hn USING KEY s WHERE s-a = 'x' AND s-n = wi ).
DATA(p7) = FILTER #( hn USING KEY s WHERE s-a = 'x' AND s-n-x = 'a' AND s-n-y = 'b' ).
DATA(p8) = FILTER #( tn USING KEY s WHERE s-a = 'x' AND s-n-x = 'a' ).
DATA(p9) = FILTER #( t USING KEY s IN f WHERE s-a = a ).
DATA(p10) = FILTER #( ta USING KEY s WHERE s = w ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  for (const code of [
    `DATA(u) = FILTER #( t USING KEY s WHERE s-b = 1 ).`,
    `DATA(u) = FILTER #( h USING KEY s WHERE s-a = 'b' ).`,
    `DATA(u) = FILTER #( tk USING KEY s WHERE s-a = 'x' AND k = 'bb' ).`,
    `DATA(u) = FILTER #( t USING KEY s WHERE s = w AND s-a = 'x' ).`,
    `DATA(u) = FILTER #( t USING KEY s WHERE s-a = 'x' AND s-a = 'y' ).`,
    `DATA(u) = FILTER #( tn USING KEY s WHERE s-n = wi ).`,
    `DATA(u) = FILTER #( t1 USING KEY s WHERE s = w ).`,
  ]) {
    it(`FILTER, structured key component, condition not possible, ${code}`, () => {
      const issues = runProgram(filterStructuredKey + "\n" + code);
      expect(issues.length).to.equal(1);
      expect(issues[0].getMessage()).to.contain("FILTER");
    });
  }

  it("LINES OF must be a table", () => {
    const abap = `
DATA tab TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
DATA row LIKE LINE OF tab.
APPEND LINES OF row TO tab.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal("LINES OF must be a table type");
  });

  it("TYPE TABLE FOR UPDATE", () => {
    const abap = `
DATA lt_upd TYPE TABLE FOR UPDATE /foo/bar\\\\moo.
WRITE / lines( lt_upd ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("RAP response and update declarations are voided", () => {
    const abap = `
TYPES t_mapped  TYPE RESPONSE FOR MAPPED EARLY ZDMO_R_RAPG_ProjectTP.
TYPES t_failed TYPE RESPONSE FOR FAILED EARLY ZDMO_R_RAPG_ProjectTP.
TYPES t_reported TYPE RESPONSE FOR REPORTED EARLY ZDMO_R_RAPG_ProjectTP.
DATA update_node TYPE TABLE FOR UPDATE ZDMO_R_RAPG_ProjectTP\\\\node.
DATA update_rapbo TYPE TABLE FOR UPDATE ZDMO_R_RAPG_ProjectTP\\\\Project.
DATA update_node_line TYPE STRUCTURE FOR UPDATE ZDMO_R_RAPG_ProjectTP\\\\node .
DATA update_rapbo_line TYPE STRUCTURE FOR UPDATE ZDMO_R_RAPG_ProjectTP\\\\Project.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("TYPE TABLE FOR CREATE, entity association", () => {
    const ddls = `
define view entity zasis_i_ruleset as select from zfoo {
  key field1
}`;
    const abap = `
DATA: rulesets_cba TYPE TABLE FOR CREATE zasis_i_ruleset\\_Items.
WRITE / lines( rulesets_cba ).`;
    const issues = runMulti([
      {filename: "zasis_i_ruleset.ddls.asddls", contents: ddls},
      {filename: "zfoobar.prog.abap", contents: abap},
    ]);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("TYPE TABLE FOR READ RESULT, association, is not generic in VALUE", () => {
    const ddls = `
define root view entity zi_val_run as select from zfoo {
  key field1
}`;
    const abap = `
TYPES ty_findings TYPE TABLE FOR READ RESULT zi_val_run\\_findings.
DATA(lt_findings) = VALUE ty_findings( ( ) ).`;
    const issues = runMulti([
      {filename: "zi_val_run.ddls.asddls", contents: ddls},
      {filename: "zfoobar.prog.abap", contents: abap},
    ]);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("TYPE TABLE FOR MAPPED EARLY, predefined secondary key pid in LOOP", () => {
    const ddls = `
define root view entity zr_entity as select from zfoo {
  key field1
}`;
    const abap = `
TYPES tt_mapped TYPE TABLE FOR MAPPED EARLY zr_entity\\\\child.
DATA lt TYPE tt_mapped.
DATA ls_other LIKE LINE OF lt.
LOOP AT lt ASSIGNING FIELD-SYMBOL(<ls>) USING KEY pid WHERE %pid = ls_other-%pid.
ENDLOOP.`;
    const issues = runMulti([
      {filename: "zr_entity.ddls.asddls", contents: ddls},
      {filename: "zfoobar.prog.abap", contents: abap},
    ]);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("TYPE TABLE FOR CREATE, predefined secondary keys entity, cid, draft and alias id", () => {
    const ddls = `
define root view entity zr_entity as select from zfoo {
  key field1
}`;
    const abap = `
DATA lt TYPE TABLE FOR CREATE zr_entity.
READ TABLE lt WITH KEY cid COMPONENTS %cid = 'A' TRANSPORTING NO FIELDS.
READ TABLE lt INTO DATA(ls) WITH KEY entity COMPONENTS field1 = 'A'.
READ TABLE lt INTO ls WITH TABLE KEY entity COMPONENTS field1 = 'A'.
LOOP AT lt INTO ls USING KEY entity WHERE field1 = 'A'.
ENDLOOP.
LOOP AT lt INTO ls USING KEY cid WHERE %cid_ref = 'A'.
ENDLOOP.
LOOP AT lt INTO ls USING KEY draft WHERE %is_draft = '01'.
ENDLOOP.
LOOP AT lt INTO ls USING KEY id WHERE field1 = 'A'.
ENDLOOP.`;
    const issues = runMulti([
      {filename: "zr_entity.ddls.asddls", contents: ddls},
      {filename: "zfoobar.prog.abap", contents: abap},
    ]);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("TYPE TABLE FOR CREATE, unknown secondary key", () => {
    const ddls = `
define root view entity zr_entity as select from zfoo {
  key field1
}`;
    const abap = `
DATA lt TYPE TABLE FOR CREATE zr_entity.
LOOP AT lt INTO DATA(ls) USING KEY bar WHERE field1 = 'A'.
ENDLOOP.`;
    const issues = runMulti([
      {filename: "zr_entity.ddls.asddls", contents: ddls},
      {filename: "zfoobar.prog.abap", contents: abap},
    ]);
    expect(issues[0]?.getMessage()).to.equal("Key bar not found in table type");
  });

  it("FOR LOCK, keys is a table, failed and reported are voided", () => {
    const ddls = `
define root view entity zi_lockentity as select from zfoo {
  key field1
}`;
    const abap = `
CLASS lcl_lock DEFINITION.
  PRIVATE SECTION.
    METHODS lock FOR LOCK IMPORTING keys FOR LOCK zi_lockentity.
ENDCLASS.
CLASS lcl_lock IMPLEMENTATION.
  METHOD lock.
    LOOP AT keys INTO DATA(key).
      WRITE / key.
    ENDLOOP.
    CLEAR failed.
    CLEAR reported.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runMulti([
      {filename: "zi_lockentity.ddls.asddls", contents: ddls},
      {filename: "zfoobar.prog.abap", contents: abap},
    ]);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("FOR LOCK, mapped is not part of the signature", () => {
    const ddls = `
define root view entity zi_lockentity as select from zfoo {
  key field1
}`;
    const abap = `
CLASS lcl_lock DEFINITION.
  PRIVATE SECTION.
    METHODS lock FOR LOCK IMPORTING keys FOR LOCK zi_lockentity.
ENDCLASS.
CLASS lcl_lock IMPLEMENTATION.
  METHOD lock.
    CLEAR mapped.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runMulti([
      {filename: "zi_lockentity.ddls.asddls", contents: ddls},
      {filename: "zfoobar.prog.abap", contents: abap},
    ]);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.contain("mapped");
  });

  for (const [description, parameters, body] of [
    ["with IMPORTING", "IMPORTING keys FOR ACTION Demo~doSomething", "LOOP AT keys INTO DATA(key). ENDLOOP."],
    ["without IMPORTING", "keys FOR ACTION Demo~doSomething", "LOOP AT keys INTO DATA(key). ENDLOOP."],
    ["multiple groups", "created FOR CREATE Demo updated FOR UPDATE Demo deleted FOR DELETE Demo",
      "LOOP AT created INTO DATA(c). ENDLOOP. LOOP AT updated INTO DATA(u). ENDLOOP. LOOP AT deleted INTO DATA(d). ENDLOOP."],
  ]) {
    it("FOR MODIFY " + description, () => {
      const abap = `
CLASS lhc_demo DEFINITION.
  PRIVATE SECTION.
    METHODS do_something FOR MODIFY ${parameters}.
ENDCLASS.
CLASS lhc_demo IMPLEMENTATION.
  METHOD do_something.
    ${body}
    CLEAR: failed, mapped, reported.
  ENDMETHOD.
ENDCLASS.`;
      expect(runProgram(abap)[0]?.getMessage()).to.equal(undefined);
    });
  }

  it("COMMIT ENTITIES declares a single response inline", () => {
    for (const response of ["FAILED", "REPORTED"]) {
      const abap = `COMMIT ENTITIES RESPONSES ${response} DATA(ls_response).
IF ls_response IS NOT INITIAL.
ENDIF.`;
      expect(runProgram(abap)[0]?.getMessage()).to.equal(undefined);
    }
  });

  it("COMMIT ENTITIES BEGIN / END with CONVERT KEY OF, inline declarations", () => {
    const abap = `
DATA pid TYPE c LENGTH 10.
COMMIT ENTITIES BEGIN RESPONSE OF zi_root FAILED DATA(failed2) REPORTED DATA(reported2).
CONVERT KEY OF zi_root FROM pid TO DATA(key).
COMMIT ENTITIES END.
IF failed2 IS NOT INITIAL OR reported2 IS NOT INITIAL OR key IS NOT INITIAL.
ENDIF.`;
    expect(runProgram(abap)[0]?.getMessage()).to.equal(undefined);
  });

  it("CONVERT KEY OF, unknown source", () => {
    const abap = `CONVERT KEY OF zi_root FROM pid TO DATA(key).`;
    expect(runProgram(abap)[0]?.getMessage()).to.contain("pid");
  });

  it("CONVERT KEY OF, dynamic entity name", () => {
    const abap = `
DATA entity_name TYPE string VALUE 'ZI_ROOT'.
DATA pid TYPE c LENGTH 10.
CONVERT KEY OF (entity_name) FROM pid TO DATA(key).
IF key IS NOT INITIAL.
ENDIF.`;
    expect(runProgram(abap)[0]?.getMessage()).to.equal(undefined);
  });

  it("CONVERT KEY OF, dynamic entity name, unknown variable", () => {
    const abap = `
DATA pid TYPE c LENGTH 10.
CONVERT KEY OF (entity_name) FROM pid TO DATA(key).`;
    expect(runProgram(abap)[0]?.getMessage()).to.contain("entity_name");
  });

  // in a system this is a global class, it is not part of the registry here
  const entityEventHandlerStub = `
CLASS cl_abap_behavior_event_handler DEFINITION ABSTRACT.
ENDCLASS.
CLASS cl_abap_behavior_event_handler IMPLEMENTATION.
ENDCLASS.`;

  it("FOR ENTITY EVENT, without IMPORTING", () => {
    const abap = entityEventHandlerStub + `
CLASS lcl_handler DEFINITION INHERITING FROM cl_abap_behavior_event_handler.
  PRIVATE SECTION.
    METHODS consume_created FOR ENTITY EVENT changed_instances FOR InspectionLot~created.
ENDCLASS.
CLASS lcl_handler IMPLEMENTATION.
  METHOD consume_created.
    DATA(first) = changed_instances[ 1 ].
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("FOR ENTITY EVENT, with IMPORTING", () => {
    const abap = entityEventHandlerStub + `
CLASS lcl_handler DEFINITION INHERITING FROM cl_abap_behavior_event_handler.
  PRIVATE SECTION.
    METHODS on_event FOR ENTITY EVENT IMPORTING events FOR root~raised.
ENDCLASS.
CLASS lcl_handler IMPLEMENTATION.
  METHOD on_event.
    LOOP AT events INTO DATA(event).
    ENDLOOP.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("FOR ENTITY EVENT, REFERENCE(name)", () => {
    const abap = entityEventHandlerStub + `
CLASS lcl_handler DEFINITION INHERITING FROM cl_abap_behavior_event_handler.
  PRIVATE SECTION.
    METHODS on_event FINAL FOR ENTITY EVENT IMPORTING REFERENCE(events) FOR root~raised.
    METHODS on_event2 FOR ENTITY EVENT REFERENCE(events) FOR root~raised.
ENDCLASS.
CLASS lcl_handler IMPLEMENTATION.
  METHOD on_event.
    LOOP AT events INTO DATA(event).
    ENDLOOP.
  ENDMETHOD.
  METHOD on_event2.
    LOOP AT events INTO DATA(event).
    ENDLOOP.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("FOR ENTITY EVENT, several events in one statement", () => {
    const abap = entityEventHandlerStub + `
CLASS lcl_handler DEFINITION INHERITING FROM cl_abap_behavior_event_handler.
  PRIVATE SECTION.
    METHODS on_events FOR ENTITY EVENT
      created_events FOR root~created
      changed_events FOR root~changed
      REFERENCE(deleted_events) FOR root~deleted.
    METHODS on_events_importing FOR ENTITY EVENT IMPORTING
      created_events FOR root~created
      REFERENCE(changed_events) FOR root~changed
      deleted_events FOR root~deleted.
ENDCLASS.
CLASS lcl_handler IMPLEMENTATION.
  METHOD on_events.
    LOOP AT created_events INTO DATA(created).
    ENDLOOP.
    LOOP AT changed_events INTO DATA(changed).
    ENDLOOP.
    LOOP AT deleted_events INTO DATA(deleted).
    ENDLOOP.
  ENDMETHOD.
  METHOD on_events_importing.
    LOOP AT created_events INTO DATA(created).
    ENDLOOP.
    LOOP AT changed_events INTO DATA(changed).
    ENDLOOP.
    LOOP AT deleted_events INTO DATA(deleted).
    ENDLOOP.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("FOR ENTITY EVENT, no failed, mapped or reported", () => {
    // no superclass, so the lookup of "reported" does not end in the void superclass
    const abap = `
CLASS lcl_handler DEFINITION.
  PRIVATE SECTION.
    METHODS on_event FOR ENTITY EVENT IMPORTING events FOR root~raised.
ENDCLASS.
CLASS lcl_handler IMPLEMENTATION.
  METHOD on_event.
    CLEAR reported.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.contain("reported");
  });

  it("FOR ENTITY EVENT, CLASS-METHODS is not allowed", () => {
    const abap = `
CLASS lcl_handler DEFINITION INHERITING FROM cl_abap_behavior_event_handler.
  PRIVATE SECTION.
    CLASS-METHODS on_event FOR ENTITY EVENT events FOR root~raised.
ENDCLASS.
CLASS lcl_handler IMPLEMENTATION.
  METHOD on_event.
    LOOP AT events INTO DATA(event).
    ENDLOOP.
  ENDMETHOD.
ENDCLASS.`;
    const reg = new Registry().addFile(new MemoryFile("zfoobar.prog.abap", abap)).parse();
    const parserErrors = reg.findIssues().filter(i => i.getKey() === "parser_error");
    expect(parserErrors.length).to.equal(1);
    expect(parserErrors[0].getStart().getRow()).to.equal(4);
  });

  it("basic WITH INDICATORS", () => {
    const abap = `
TYPES: BEGIN OF ty,
         fname TYPE i,
       END OF ty.
TYPES indicatortype TYPE ty WITH INDICATORS ind.
DATA bar TYPE indicatortype.

WRITE / bar-ind-fname.
WRITE / bar-fname.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("table expression, unknown data", () => {
// note: this is unknown, so no syntax error as such, to not cascade the unknown error
    const abap = `
DATA foo TYPE ty_unknown.
WRITE / foo[ 1 ].`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("structure, unknown data, dont cascade errors", () => {
// note: this is unknown, so no syntax error as such, to not cascade the unknown error
    const abap = `
DATA ls_result TYPE zunknown.
WRITE ls_result-bar.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("https://github.com/abap2xlsx/abap2xlsx/issues/1341", () => {
    const abap = `
types: begin of ty,
         obj_type type c length 10,
         obj_name type c length 10,
       end of ty.
TYPES ty_results_tt TYPE STANDARD TABLE OF ty WITH DEFAULT KEY
                       WITH NON-UNIQUE SORTED KEY sec_key
                       COMPONENTS obj_type obj_name.
DATA foo type ty_results_tt.
FIELD-SYMBOLS <style1> TYPE voided.
LOOP AT foo ASSIGNING <style1> USING KEY sec_key WHERE obj_type IS INITIAL.
ENDLOOP.`;
    const issues = runProgram(abap, [], Release.v702);
    expect(issues[0]?.getMessage()).to.include("key check with IS INITIAL");
  });

  it("https://github.com/abap2xlsx/abap2xlsx/issues/1341 ok", () => {
// this is okay, the match field is not part of the key
    const abap = `
types: begin of ty,
         obj_type type c length 10,
         obj_name type c length 10,
         match type c length 1,
       end of ty.
TYPES ty_results_tt TYPE STANDARD TABLE OF ty WITH DEFAULT KEY
                       WITH NON-UNIQUE SORTED KEY sec_key
                       COMPONENTS obj_type obj_name.
DATA foo type ty_results_tt.
FIELD-SYMBOLS <style1> TYPE voided.
LOOP AT foo ASSIGNING <style1>
          USING KEY sec_key
          WHERE obj_type = 'sdf'
          AND obj_name = 'sdf'
          AND match IS INITIAL.
ENDLOOP.`;
    const issues = runProgram(abap, [], Release.v702);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("LOOP USING KEY secondary key, top-level OR in WHERE", () => {
    const abap = `
TYPES: BEGIN OF ty, a TYPE i, b TYPE i, END OF ty.
DATA t TYPE STANDARD TABLE OF ty WITH NON-UNIQUE KEY a b
       WITH NON-UNIQUE SORTED KEY k COMPONENTS a.
DATA r TYPE ty.
LOOP AT t INTO r USING KEY k WHERE a = 1 OR b = 2.
ENDLOOP.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.include("top-level OR not allowed");
  });

  it("LOOP USING KEY secondary key, OR inside parentheses, ok", () => {
    const abap = `
TYPES: BEGIN OF ty, a TYPE i, b TYPE i, END OF ty.
DATA t TYPE STANDARD TABLE OF ty WITH NON-UNIQUE KEY a b
       WITH NON-UNIQUE SORTED KEY k COMPONENTS a.
DATA r TYPE ty.
LOOP AT t INTO r USING KEY k WHERE a = 1 AND ( b = 2 OR b = 0 ).
ENDLOOP.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("LOOP USING KEY dynamic key name, top-level OR, ok", () => {
    const abap = `
TYPES: BEGIN OF ty, a TYPE i, b TYPE i, END OF ty.
DATA t TYPE STANDARD TABLE OF ty WITH NON-UNIQUE KEY a b
       WITH NON-UNIQUE SORTED KEY k COMPONENTS a.
DATA r TYPE ty.
DATA name TYPE string VALUE 'K'.
LOOP AT t INTO r USING KEY (name) WHERE a = 1 OR b = 2.
ENDLOOP.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("LOOP without USING KEY, top-level OR, ok", () => {
    const abap = `
TYPES: BEGIN OF ty, a TYPE i, b TYPE i, END OF ty.
DATA t TYPE STANDARD TABLE OF ty WITH NON-UNIQUE KEY a b
       WITH NON-UNIQUE SORTED KEY k COMPONENTS a.
DATA r TYPE ty.
LOOP AT t INTO r WHERE a = 1 OR b = 2.
ENDLOOP.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("LOOP USING KEY primary_key, top-level OR, ok", () => {
    const abap = `
TYPES: BEGIN OF ty, a TYPE i, b TYPE i, END OF ty.
DATA t TYPE STANDARD TABLE OF ty WITH NON-UNIQUE KEY a b
       WITH NON-UNIQUE SORTED KEY k COMPONENTS a.
DATA r TYPE ty.
LOOP AT t INTO r USING KEY primary_key WHERE a = 1 OR b = 2.
ENDLOOP.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("infer BASE value", () => {
    const abap = `
TYPES: BEGIN OF ty,
         value1 TYPE i,
       END OF ty.
DATA lt_res TYPE STANDARD TABLE OF ty WITH EMPTY KEY.
DATA ls_row LIKE LINE OF lt_res.

APPEND CORRESPONDING #( BASE ( VALUE #(
  value1 = 1 ) ) ls_row ) TO lt_res.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("SELECT, CASE ELSE, okay", () => {
    const abap = `
DATA foo TYPE c LENGTH 10.
SELECT SINGLE FROM t100 FIELDS
  CASE WHEN arbgb = ' ' THEN @foo ELSE arbgb END
  AS alias
  INTO @DATA(sdf).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, ranges", () => {
    const abap = `
TYPES ty_char4 TYPE c LENGTH 4.
DATA lt_range TYPE RANGE OF ty_char4.
lt_range = VALUE #( sign = 'I'
  option = 'EQ' ( low  = 'ABCD' )
  option = 'BT' ( low  = '1111' high = '2222' ) ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("include structure, voided headered table", () => {
    const abap = `
DATA BEGIN OF tab OCCURS 10.
INCLUDE STRUCTURE voided.
DATA END OF tab.

DATA BEGIN OF foo.
INCLUDE STRUCTURE tab.
DATA END OF foo.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("basic FIELD-GROUPS", () => {
    const abap = `
FIELD-GROUPS header.
INSERT VALUE #( ) INTO header.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("more INCLUDE STRUCTURE", () => {
    const abap = `
DATA: BEGIN OF zedi_pos,
        xfii TYPE x LENGTH 2,
      END OF zedi_pos.
DATA BEGIN OF edi_line OCCURS 100.
    INCLUDE STRUCTURE zedi_pos.
DATA END OF edi_line.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("SELECTION-SCREEN test dashed title", () => {
    const abap = `
SELECTION-SCREEN BEGIN OF SCREEN 2000 TITLE foo-bar.
SELECTION-SCREEN END OF SCREEN 2000.

START-OF-SELECTION.
  foo-bar = 'hello'.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("FORM USING with dashed parameter name", () => {
    const abap = `
FORM run USING foo-tabix.
  WRITE foo-tabix.
ENDFORM.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("FORM CHANGING with dashed parameter name", () => {
    const abap = `
FORM run CHANGING foo-tabix.
  WRITE foo-tabix.
ENDFORM.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("FORM TABLES with dashed parameter name", () => {
    const abap = `
FORM run TABLES foo-tabix.
  WRITE foo-tabix.
ENDFORM.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("Table control, SCREEN field", () => {
    const abap = `
CONTROLS tablecontrol TYPE TABLEVIEW USING SCREEN 2000.
DATA lv_line LIKE LINE OF tablecontrol-cols.
IF lv_line-screen-group1 EQ 'A'.
ENDIF.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("Voided ranges with date offsets", () => {
    const abap = `
TABLES voided.
RANGES datum FOR voided-date.

WRITE: datum-low(4),
       datum-low+4(2),
       datum-low+6(2),
       datum-high(4),
       datum-high+4(2),
       datum-high+6(2).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("COMMON PART, lower case", () => {
    const abap = `
data begin of common part hello.
data world type i.
data end of common part.

START-OF-SELECTION.
  world = world - 1.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("Macro, sy-repid", () => {
    const abap = `
DEFINE _foo.
WRITE / sy-repid.
END-OF-DEFINITION.

_foo.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("Macro, sy-repid, another", () => {
    const abap = `
DEFINE _foo.
WRITE / sy-repid(1).
END-OF-DEFINITION.

_foo.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("Move, not compatible", () => {
    const abap = `
TYPES: BEGIN OF ty_branch,
         display_name TYPE string,
         up_to_date   TYPE abap_bool,
       END OF ty_branch.

TYPES:
  BEGIN OF ty_git_branch,
    sha1         TYPE x LENGTH 40,
    name         TYPE string,
  END OF ty_git_branch.

DATA foo1 TYPE ty_branch.
DATA foo2 TYPE ty_git_branch.

foo1 = foo2.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.include("Incompatible types");
  });

  it("Move, compatible", () => {
    const abap = `
TYPES: BEGIN OF ty_foo1,
         display_name TYPE string,
       END OF ty_foo1.

TYPES: BEGIN OF ty_foo2,
         name TYPE string,
       END OF ty_foo2.

DATA foo1 TYPE ty_foo1.
DATA foo2 TYPE ty_foo2.

foo1 = foo2.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("Move, compatible", () => {
    const abap = `
TYPES: BEGIN OF ty_foo1,
         display_name TYPE c length 2,
         bar type i,
       END OF ty_foo1.

TYPES: BEGIN OF ty_foo2,
         name         TYPE c length 2,
       END OF ty_foo2.

DATA foo1 TYPE ty_foo1.
DATA foo2 TYPE ty_foo2.

foo1 = foo2.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, local class with setup method in public section", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS setup.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD setup.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("error, special test method must be private", () => {
    const abap = `
CLASS lcl DEFINITION FOR TESTING.
  PUBLIC SECTION.
    METHODS setup.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD setup.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.include("must be private");
  });

  it("ok, special test method is private", () => {
    const abap = `
CLASS lcl DEFINITION FOR TESTING.
  PRIVATE SECTION.
    METHODS setup.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD setup.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("INDEX on hashed table not possible", () => {
    const abap = `
TYPES: BEGIN OF ty,
         foo TYPE c LENGTH 10,
       END OF ty.
DATA tab TYPE HASHED TABLE OF ty WITH UNIQUE KEY foo.
DATA row LIKE LINE OF tab.
READ TABLE tab INTO row INDEX 1.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.include("INDEX on hashed table not possible");
  });

  it("DELETE FROM hashed table not possible", () => {
    const abap = `
TYPES: BEGIN OF ty,
         foo TYPE c LENGTH 10,
       END OF ty.
DATA tab TYPE HASHED TABLE OF ty WITH UNIQUE KEY foo.
DELETE tab FROM 10.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.include("Implicit or explicit index operation on hashed table is not possible");
  });

  it("DELETE FROM hashed table component not possible", () => {
    const abap = `
TYPES: BEGIN OF ty,
         foo TYPE c LENGTH 10,
       END OF ty.
TYPES: BEGIN OF ty_info,
         missing_remote TYPE HASHED TABLE OF ty WITH UNIQUE KEY foo,
       END OF ty_info.
DATA cs_information TYPE ty_info.
CONSTANTS c_max TYPE i VALUE 50.
DELETE cs_information-missing_remote FROM c_max.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.include("Implicit or explicit index operation on hashed table is not possible");
  });

  it("DELETE FROM configured ambigious void", () => {
    const abap = `
TYPES: BEGIN OF ty,
         foo TYPE c LENGTH 10,
       END OF ty.
DATA wlk1 TYPE HASHED TABLE OF ty WITH UNIQUE KEY foo.
DATA ls_wlk1_to_delete TYPE i.
DELETE wlk1 FROM ls_wlk1_to_delete.`;
    const issues = runProgram(abap, [], undefined, undefined, undefined, ["WLK1"]);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("DELETE INDEX hashed table not possible", () => {
    const abap = `
TYPES: BEGIN OF ty,
         foo TYPE c LENGTH 10,
       END OF ty.
DATA tab TYPE HASHED TABLE OF ty WITH UNIQUE KEY foo.
DELETE tab INDEX 1.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.include("Implicit or explicit index operation on hashed table is not possible");
  });

  it("MODIFY INDEX hashed table not possible", () => {
    const abap = `
TYPES: BEGIN OF ty,
         foo TYPE c LENGTH 10,
       END OF ty.
DATA tab TYPE HASHED TABLE OF ty WITH UNIQUE KEY foo.
DATA row TYPE ty.
MODIFY tab FROM row INDEX 1.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.include("Implicit or explicit index operation on hashed table is not possible");
  });

  it("index operations on hashed table USING KEY secondary key, okay", () => {
    const abap = `
TYPES: BEGIN OF ty,
         foo TYPE c LENGTH 10,
         bar TYPE i,
         moo TYPE i,
       END OF ty.
DATA tab TYPE HASHED TABLE OF ty WITH UNIQUE KEY foo WITH NON-UNIQUE SORTED KEY sec COMPONENTS bar.
DATA row TYPE ty.
DELETE tab USING KEY sec FROM 2.
DELETE tab INDEX 1 USING KEY sec.
MODIFY tab INDEX 1 USING KEY sec FROM row TRANSPORTING moo.
MODIFY tab FROM row INDEX 1 USING KEY sec TRANSPORTING moo.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("DELETE FROM hashed table USING KEY primary_key not possible", () => {
    const abap = `
TYPES: BEGIN OF ty,
         foo TYPE c LENGTH 10,
         bar TYPE i,
         moo TYPE i,
       END OF ty.
DATA tab TYPE HASHED TABLE OF ty WITH UNIQUE KEY foo WITH NON-UNIQUE SORTED KEY sec COMPONENTS bar.
DATA row TYPE ty.
DELETE tab USING KEY primary_key FROM 2.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.include("Implicit or explicit index operation on hashed table is not possible");
  });

  it("MODIFY INDEX hashed table USING KEY primary_key not possible", () => {
    const abap = `
TYPES: BEGIN OF ty,
         foo TYPE c LENGTH 10,
         bar TYPE i,
         moo TYPE i,
       END OF ty.
DATA tab TYPE HASHED TABLE OF ty WITH UNIQUE KEY foo WITH NON-UNIQUE SORTED KEY sec COMPONENTS bar.
DATA row TYPE ty.
MODIFY tab INDEX 1 USING KEY primary_key FROM row TRANSPORTING moo.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.include("Implicit or explicit index operation on hashed table is not possible");
  });

  it("MODIFY TABLE hashed table, okay", () => {
    const abap = `
TYPES: BEGIN OF ty,
         foo TYPE c LENGTH 10,
       END OF ty.
DATA tab TYPE HASHED TABLE OF ty WITH UNIQUE KEY foo.
DATA row TYPE ty.
MODIFY TABLE tab FROM row.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(0);
  });

  it("LOOP AT FROM hashed table not possible", () => {
    const abap = `
TYPES: BEGIN OF ty,
         foo TYPE c LENGTH 10,
       END OF ty.
DATA tab TYPE HASHED TABLE OF ty WITH UNIQUE KEY foo.
DATA row TYPE ty.
LOOP AT tab INTO row FROM 1.
ENDLOOP.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.include("Implicit or explicit index operation on hashed table is not possible");
  });

  it("LOOP AT hashed table WHERE, okay", () => {
    const abap = `
TYPES: BEGIN OF ty,
         foo TYPE c LENGTH 10,
       END OF ty.
DATA tab TYPE HASHED TABLE OF ty WITH UNIQUE KEY foo.
DATA row TYPE ty.
LOOP AT tab INTO row WHERE foo = '1'.
ENDLOOP.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(0);
  });

  it("DELETE ADJACENT DUPLICATES FROM hashed table", () => {
    const abap = `
TYPES: BEGIN OF ty,
         bar TYPE i,
         moo TYPE c LENGTH 2,
       END OF ty.
TYPES tytt TYPE HASHED TABLE OF ty WITH UNIQUE KEY bar.
DATA itab TYPE tytt.
DELETE ADJACENT DUPLICATES FROM itab.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("Structure voided field, expect syntax error the field does not exist", () => {
    const abap = `
TYPES: BEGIN OF ty_item,
         foo TYPE voided,
       END OF ty_item.
DATA(ls_item) = VALUE ty_item( object = 2 ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.include("does not exist in structure");
  });

  it("Structure voided structure, then its okay", () => {
    const abap = `
TYPES BEGIN OF ty_item.
TYPES foo TYPE voided.
INCLUDE STRUCTURE voidddd.
TYPES END OF ty_item.
DATA(ls_item) = VALUE ty_item( object = 2 ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("Inline generic data definition", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS foo EXPORTING bar TYPE data.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD foo.
    foo( IMPORTING bar = DATA(sdf) ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.include("DATA definition cannot be generic");
  });

  it("ok, ref generic fs", () => {
    const abap = `
FIELD-SYMBOLS <fs> TYPE any.
DATA(ref) = REF #( <fs> ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, fs some offsets", () => {
    const abap = `
FIELD-SYMBOLS <fs>.
WRITE <fs>+6(2).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, fs some offsets, simple", () => {
    const abap = `
FIELD-SYMBOLS <fs> TYPE simple.
WRITE <fs>+6(2).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("dont cascade unknown error", () => {
    const abap = `
DATA t_dest LIKE zdest OCCURS 0 WITH HEADER LINE.
t_dest-mandt = sy-mandt.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("dont cascade unknown error 2", () => {
    const abap = `
DATA foo TYPE STANDARD TABLE OF zunknown WITH HEADER LINE.
WRITE foo-bar.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("dont cascade unknown error 3", () => {
    const abap = `
DATA tab TYPE ztytab.
READ TABLE tab INDEX 1 TRANSPORTING NO FIELDS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("SELECT, for all entries, dont cascade unknown error", () => {
    const abap = `
DATA: lt_fae TYPE zddicttyp.
SELECT column FROM table INTO TABLE @DATA(lt_results)
  FOR ALL ENTRIES IN @lt_fae
  WHERE column = @lt_fae-field.

DELETE TABLE lt_results FROM 10.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  const faeTypes = `
TYPES: BEGIN OF ty,
         matnr TYPE c LENGTH 18,
         werks TYPE c LENGTH 4,
       END OF ty.
DATA lt  TYPE STANDARD TABLE OF ty WITH DEFAULT KEY.
DATA res TYPE STANDARD TABLE OF ty WITH DEFAULT KEY.`;

  it("SELECT FOR ALL ENTRIES, field after IN ( SELECT ) subquery", () => {
    const abap = faeTypes + `
SELECT matnr, werks FROM marc INTO TABLE @res
  FOR ALL ENTRIES IN @lt
  WHERE werks IN ( SELECT werks FROM t001w WHERE werks = 'X' )
    AND matnr = @lt-matnr.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("SELECT FOR ALL ENTRIES, field after EXISTS ( SELECT ) subquery", () => {
    const abap = faeTypes + `
SELECT matnr, werks FROM marc INTO TABLE @res
  FOR ALL ENTRIES IN @lt
  WHERE EXISTS ( SELECT werks FROM t001w WHERE werks = 'X' )
    AND matnr = @lt-matnr.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("SELECT FOR ALL ENTRIES, outer FAE table used inside subquery", () => {
    const abap = faeTypes + `
SELECT matnr, werks FROM marc INTO TABLE @res
  FOR ALL ENTRIES IN @lt
  WHERE werks IN ( SELECT werks FROM t001w WHERE werks = @lt-werks )
    AND matnr = @lt-matnr.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("SELECT without FOR ALL ENTRIES, table without header, after subquery", () => {
    const abap = faeTypes + `
SELECT matnr, werks FROM marc INTO TABLE @res
  WHERE werks IN ( SELECT werks FROM t001w WHERE werks = 'X' )
    AND matnr = @lt-matnr.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.contain("Table without header, cannot access fields");
  });

  it("SELECT without FOR ALL ENTRIES, table without header", () => {
    const abap = faeTypes + `
SELECT matnr, werks FROM marc INTO TABLE @res
  WHERE matnr = @lt-matnr.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.contain("Table without header, cannot access fields");
  });

  it("SELECT FOR ALL ENTRIES with subquery, FAE table not accessible after the statement", () => {
    const abap = faeTypes + `
SELECT matnr, werks FROM marc INTO TABLE @res
  FOR ALL ENTRIES IN @lt
  WHERE werks IN ( SELECT werks FROM t001w WHERE werks = 'X' )
    AND matnr = @lt-matnr.
WRITE lt-matnr.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.contain("Table without header, cannot access fields");
  });

  it("SELECT FOR ALL ENTRIES, nested subquery with its own FOR ALL ENTRIES keeps scopes balanced", () => {
    const abap = faeTypes + `
DATA lt2 TYPE STANDARD TABLE OF ty WITH DEFAULT KEY.
SELECT matnr, werks FROM marc INTO TABLE @res
  FOR ALL ENTRIES IN @lt
  WHERE werks IN ( SELECT werks FROM t001w FOR ALL ENTRIES IN @lt2 WHERE werks = @lt2-werks )
    AND matnr = @lt-matnr.
WRITE lt-matnr.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0]?.getMessage()).to.contain("Table without header, cannot access fields");
    expect(issues[0]?.getStart().getRow()).to.equal(13);
  });

  it("APPEND, dont cascade unknown error", () => {
    const abap = `
DATA tab TYPE zunknown.
APPEND VALUE #( ) TO tab.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("CONVERT TIME STAMP inlines", () => {
    const abap = `
DATA stamp TYPE timestamp.
DATA tz TYPE c LENGTH 3.

CONVERT TIME STAMP stamp TIME ZONE tz
  INTO DATE DATA(dattmst) TIME DATA(tim)
  DAYLIGHT SAVING TIME DATA(dst).

WRITE / dattmst.
WRITE / tim.
WRITE / dst.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("SELECT: ORDER BY ok1", () => {
    const abap = `
SELECT * FROM t100
  INTO TABLE @DATA(foobar)
  WHERE arbgb = 'FOO'
  ORDER BY arbgb.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("SELECT: ORDER BY ok2", () => {
    const abap = `
SELECT * FROM t100
  INTO TABLE @DATA(lt_tab1)
  UP TO 5 ROWS
  ORDER BY arbgb.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("SELECT: ORDER BY must be before INTO, after WHERE", () => {
    const abap = `
SELECT * FROM t100
  WHERE arbgb = 'FOO'
  INTO TABLE @DATA(lt_tab1)
  UP TO 5 ROWS
  ORDER BY arbgb.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.include("ORDER BY must be before INTO");
  });

  it("SELECT: UP TO must be after INTO in strict mode", () => {
    const abap = `
FIELD-SYMBOLS <ft_result> TYPE ANY TABLE.
DATA lv_from TYPE string.
DATA lt_select TYPE string.
DATA lt_where TYPE string.
DATA lt_having TYPE string.
DATA lt_order_by TYPE string.
DATA lt_group_by TYPE string.
DATA lv_row_count TYPE i.

SELECT (lt_select)
  FROM (lv_from)
  UP TO @lv_row_count ROWS
  WHERE (lt_where)
  GROUP BY (lt_group_by)
  HAVING (lt_having)
  ORDER BY (lt_order_by)
  INTO CORRESPONDING FIELDS OF TABLE @<ft_result>.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(`The addition "UP TO n ROWS" must only be placed after the INTO/APPENDING clause.`);
  });

  it("SELECT: UP TO must be after INTO in strict mode, quick fix", () => {
    const abap = `
FIELD-SYMBOLS <ft_result> TYPE ANY TABLE.
DATA lv_from TYPE string.
DATA lt_select TYPE string.
DATA lt_where TYPE string.
DATA lv_row_count TYPE i.

SELECT (lt_select)
  FROM (lv_from)
  UP TO @lv_row_count ROWS
  WHERE (lt_where)
  INTO CORRESPONDING FIELDS OF TABLE @<ft_result>.`;
    const expected = `
FIELD-SYMBOLS <ft_result> TYPE ANY TABLE.
DATA lv_from TYPE string.
DATA lt_select TYPE string.
DATA lt_where TYPE string.
DATA lv_row_count TYPE i.

SELECT (lt_select)
  FROM (lv_from)
  WHERE (lt_where)
  INTO CORRESPONDING FIELDS OF TABLE @<ft_result> UP TO @lv_row_count ROWS.`;
    const file = new MemoryFile("zfoobar.prog.abap", abap);
    const reg: IRegistry = new Registry().addFile(file);
    let issues = run(reg);
    expect(issues[0]?.getMessage()).to.equal(`The addition "UP TO n ROWS" must only be placed after the INTO/APPENDING clause.`);
    expect(issues[0]?.getDefaultFix()).to.not.equal(undefined);

    applyEditSingle(reg, issues[0].getDefaultFix()!);

    issues = run(reg);
    expect(issues[0]?.getMessage()).to.equal(undefined);
    expect(reg.getFileByName("zfoobar.prog.abap")?.getRaw()).to.equal(expected);
  });

  it("SELECT: UP TO before FROM ok in strict mode", () => {
    const abap = `
SELECT *
  UP TO 10 ROWS
  FROM t100
  INTO TABLE @DATA(lt_t100)
  WHERE sprsl = @sy-langu.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("SELECT: ORDER BY DESCENDING in loop ok", () => {
    const abap = `
DATA row TYPE tadir.
DATA object_name TYPE tadir-obj_name.
SELECT * FROM tadir
    UP TO 1 ROWS
    INTO @row
    WHERE obj_name = @object_name
    ORDER BY obj_name DESCENDING.
ENDSELECT.`;
    const issues = runProgram(abap, [], undefined, undefined, LanguageVersion.Normal);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("SELECT: ORDER BY DESCENDING with inline table and ranges ok", () => {
    const abap = `
DATA lr_langu TYPE RANGE OF t100-sprsl.
DATA lr_id TYPE RANGE OF t100-arbgb.
DATA lr_number TYPE RANGE OF t100-msgnr.
DATA ls_filter TYPE t100.

SELECT * FROM t100
  UP TO 1 ROWS
  INTO TABLE @DATA(lt_rows)
  WHERE sprsl IN @lr_langu
    AND arbgb IN @lr_id
    AND msgnr IN @lr_number
    AND text  LT @ls_filter-text
    AND sprsl EQ @abap_false
  ORDER BY text DESCENDING.`;
    const issues = runProgram(abap, [], undefined, undefined, LanguageVersion.Normal);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("SELECT: ORDER BY DESCENDING with inline table and ranges ok, also okay with int", () => {
    const abap = `
DATA lr_langu TYPE RANGE OF t100-sprsl.
DATA lr_id TYPE RANGE OF t100-arbgb.
DATA lr_number TYPE RANGE OF t100-msgnr.
DATA ls_filter TYPE t100.
DATA int TYPE i.

SELECT * FROM t100
  UP TO @int ROWS
  INTO TABLE @DATA(dataasdf)
  WHERE sprsl IN @lr_langu
    AND arbgb IN @lr_id
    AND msgnr IN @lr_number
    AND text  LT @ls_filter-text
    AND sprsl EQ @abap_false
  ORDER BY text DESCENDING.`;
    const issues = runProgram(abap, [], undefined, undefined, LanguageVersion.Normal);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("SELECT: INTO CORRESPONDING FIELDS OF TABLE with ranges, 702", () => {
    const abap = `
    DATA lr_carrid TYPE RANGE OF sflight-carrid.
    DATA lt_result TYPE STANDARD TABLE OF sflight.
    SELECT * FROM sflight INTO TABLE lt_result
      WHERE carrid IN lr_carrid.`;
    const reg = new Registry();
    reg.addFile(new MemoryFile("zfoobar.prog.abap", abap));
    const issues = run(reg, [], Release.v702);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("SELECT: ORDER BY DESCENDING in loop, cloud not okay", () => {
    const abap = `
DATA row TYPE tadir.
SELECT * FROM tadir
    UP TO 1 ROWS
    INTO @row
    ORDER BY obj_name DESCENDING.
ENDSELECT.`;
    const issues = runProgram(abap, [], undefined, undefined, LanguageVersion.Cloud);
    expect(issues[0]?.getMessage()).to.equal(`The addition "UP TO n ROWS" must only be placed after the INTO/APPENDING clause.`);
  });

  it("CONCATENATE: error, structure is not bytelike", () => {
    const abap = `
TYPES: BEGIN OF ty,
         hex TYPE x LENGTH 100,
       END OF ty.
DATA tab TYPE STANDARD TABLE OF ty WITH EMPTY KEY.
DATA xstr TYPE xstring.
CONCATENATE LINES OF tab INTO xstr IN BYTE MODE.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.include("Source row type must not be a structure in BYTE mode");
  });

  it("string template, utclong", () => {
    const abap = `
DATA lv_created_at TYPE utclong.
DATA(data_to_write) = |at { lv_created_at }|.
WRITE / data_to_write.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("utclong_add, all parameters", () => {
    const abap = `
DATA ts TYPE utclong.
DATA minutes TYPE int8.
DATA seconds TYPE decfloat34.
ts = utclong_add( val = ts days = 1 hours = 2 minutes = minutes seconds = seconds ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("utclong_add, hour is not a parameter", () => {
    const abap = `
DATA ts TYPE utclong.
ts = utclong_add( val = ts hour = 2 ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.not.equal(undefined);
  });

  it("utclong_current, incompatible with timestampl", () => {
    const dtel = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_DTEL" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD04V>
    <ROLLNAME>TIMESTAMPL</ROLLNAME>
    <DATATYPE>DEC</DATATYPE>
    <LENG>000021</LENG>
    <DECIMALS>000007</DECIMALS>
   </DD04V>
  </asx:values>
 </asx:abap>
</abapGit>`;
    const abap = `
DATA ts TYPE timestampl.
ts = utclong_current( ).`;
    const issues = runMulti([
      {filename: "zfoobar.prog.abap", contents: abap},
      {filename: "timestampl.dtel.xml", contents: dtel},
    ]);
    expect(issues[0]?.getMessage()).to.equal("Incompatible types");
  });

  it("private static method, called from another class", () => {
    const abap = `
CLASS lhc_porequest DEFINITION.
  PRIVATE SECTION.
    TYPES:
      BEGIN OF ts_pending,
        purch_doc TYPE i,
      END OF ts_pending,
      tt_pending TYPE STANDARD TABLE OF ts_pending WITH EMPTY KEY.

    CLASS-DATA gt_pending TYPE tt_pending.
    CLASS-METHODS get_pending RETURNING VALUE(rt) TYPE tt_pending.
ENDCLASS.

CLASS lhc_porequest IMPLEMENTATION.
  METHOD get_pending.
    rt = gt_pending.
  ENDMETHOD.
ENDCLASS.

CLASS lsc_zpc_r_po_req_tp DEFINITION .
  PROTECTED SECTION.
    METHODS save_modified.
ENDCLASS.

CLASS lsc_zpc_r_po_req_tp IMPLEMENTATION.
  METHOD save_modified.
    DATA(lt_pending) = lhc_porequest=>get_pending( ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(`Method "get_pending" is private and cannot be accessed`);
  });

  it("private methods, called from local friend testclass", () => {
    const clas = `
CLASS zcl_sdfsdf DEFINITION PUBLIC CREATE PUBLIC.
  PRIVATE SECTION.
    METHODS instance_method RETURNING VALUE(rv_val) TYPE i.
    CLASS-METHODS static_method RETURNING VALUE(rv_val) TYPE i.
ENDCLASS.

CLASS zcl_sdfsdf IMPLEMENTATION.
  METHOD instance_method.
  ENDMETHOD.
  METHOD static_method.
  ENDMETHOD.
ENDCLASS.`;
    const test = `
CLASS ltcl_test DEFINITION DEFERRED.
CLASS zcl_sdfsdf DEFINITION LOCAL FRIENDS ltcl_test.

CLASS ltcl_test DEFINITION FINAL FOR TESTING RISK LEVEL HARMLESS DURATION SHORT.
  PRIVATE SECTION.
    METHODS test01 FOR TESTING.
ENDCLASS.

CLASS ltcl_test IMPLEMENTATION.
  METHOD test01.
    DATA lo_ref TYPE REF TO zcl_sdfsdf.
    CREATE OBJECT lo_ref.
    DATA(lv_one) = lo_ref->instance_method( ).
    DATA(lv_two) = zcl_sdfsdf=>static_method( ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runMulti([
      {filename: "zcl_sdfsdf.clas.abap", contents: clas},
      {filename: "zcl_sdfsdf.clas.testclasses.abap", contents: test}]);
    expect(issues[0]?.getMessage()).to.equals(undefined);
  });

  it("protected method, called from local friend testclass", () => {
    const clas = `
CLASS zcl_sdfsdf DEFINITION PUBLIC CREATE PUBLIC.
  PROTECTED SECTION.
    CLASS-METHODS static_method RETURNING VALUE(rv_val) TYPE i.
ENDCLASS.

CLASS zcl_sdfsdf IMPLEMENTATION.
  METHOD static_method.
  ENDMETHOD.
ENDCLASS.`;
    const test = `
CLASS ltcl_test DEFINITION DEFERRED.
CLASS zcl_sdfsdf DEFINITION LOCAL FRIENDS ltcl_test.

CLASS ltcl_test DEFINITION FINAL FOR TESTING RISK LEVEL HARMLESS DURATION SHORT.
  PRIVATE SECTION.
    METHODS test01 FOR TESTING.
ENDCLASS.

CLASS ltcl_test IMPLEMENTATION.
  METHOD test01.
    DATA(lv_val) = zcl_sdfsdf=>static_method( ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runMulti([
      {filename: "zcl_sdfsdf.clas.abap", contents: clas},
      {filename: "zcl_sdfsdf.clas.testclasses.abap", contents: test}]);
    expect(issues[0]?.getMessage()).to.equals(undefined);
  });

  it("private method, called from global friend", () => {
    const clas1 = `
CLASS zcl_sdfsdf DEFINITION PUBLIC CREATE PUBLIC GLOBAL FRIENDS zcl_friend.
  PRIVATE SECTION.
    CLASS-METHODS static_method RETURNING VALUE(rv_val) TYPE i.
ENDCLASS.

CLASS zcl_sdfsdf IMPLEMENTATION.
  METHOD static_method.
  ENDMETHOD.
ENDCLASS.`;
    const clas2 = `
CLASS zcl_friend DEFINITION PUBLIC CREATE PUBLIC.
  PUBLIC SECTION.
    METHODS run.
ENDCLASS.

CLASS zcl_friend IMPLEMENTATION.
  METHOD run.
    DATA(lv_val) = zcl_sdfsdf=>static_method( ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runMulti([
      {filename: "zcl_sdfsdf.clas.abap", contents: clas1},
      {filename: "zcl_friend.clas.abap", contents: clas2}]);
    expect(issues[0]?.getMessage()).to.equals(undefined);
  });

  it("PUBLIC class with FRIENDS, must be GLOBAL FRIENDS", () => {
    const clas1 = `
CLASS zcl_sdfsdf DEFINITION PUBLIC CREATE PUBLIC FRIENDS zcl_friend.
ENDCLASS.
CLASS zcl_sdfsdf IMPLEMENTATION.
ENDCLASS.`;
    const clas2 = `
CLASS zcl_friend DEFINITION PUBLIC CREATE PUBLIC.
ENDCLASS.
CLASS zcl_friend IMPLEMENTATION.
ENDCLASS.`;
    const issues = runMulti([
      {filename: "zcl_sdfsdf.clas.abap", contents: clas1},
      {filename: "zcl_friend.clas.abap", contents: clas2}]);
    expect(issues[0]?.getMessage()).to.include("GLOBAL FRIENDS");
  });

  it("local class with GLOBAL FRIENDS, error", () => {
    const abap = `
CLASS lcl_friend DEFINITION.
ENDCLASS.
CLASS lcl_friend IMPLEMENTATION.
ENDCLASS.
CLASS lcl_bar DEFINITION GLOBAL FRIENDS lcl_friend.
ENDCLASS.
CLASS lcl_bar IMPLEMENTATION.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.include("GLOBAL FRIENDS");
  });

  it("private method, called from friend, local classes", () => {
    const abap = `
CLASS lcl_friend DEFINITION DEFERRED.

CLASS lcl_bar DEFINITION FRIENDS lcl_friend.
  PRIVATE SECTION.
    CLASS-METHODS static_method RETURNING VALUE(rv_val) TYPE i.
ENDCLASS.

CLASS lcl_bar IMPLEMENTATION.
  METHOD static_method.
  ENDMETHOD.
ENDCLASS.

CLASS lcl_friend DEFINITION.
  PUBLIC SECTION.
    METHODS run.
ENDCLASS.

CLASS lcl_friend IMPLEMENTATION.
  METHOD run.
    DATA(lv_val) = lcl_bar=>static_method( ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equals(undefined);
  });

  it("private method, called from subclass of friend", () => {
    const abap = `
CLASS lcl_friend DEFINITION DEFERRED.

CLASS lcl_bar DEFINITION FRIENDS lcl_friend.
  PRIVATE SECTION.
    CLASS-METHODS static_method RETURNING VALUE(rv_val) TYPE i.
ENDCLASS.

CLASS lcl_bar IMPLEMENTATION.
  METHOD static_method.
  ENDMETHOD.
ENDCLASS.

CLASS lcl_friend DEFINITION.
ENDCLASS.

CLASS lcl_friend IMPLEMENTATION.
ENDCLASS.

CLASS lcl_sub DEFINITION INHERITING FROM lcl_friend.
  PUBLIC SECTION.
    METHODS run.
ENDCLASS.

CLASS lcl_sub IMPLEMENTATION.
  METHOD run.
    DATA(lv_val) = lcl_bar=>static_method( ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equals(undefined);
  });

  it("private method, called from class implementing friended interface", () => {
    const abap = `
INTERFACE lif_friend.
ENDINTERFACE.

CLASS lcl_bar DEFINITION FRIENDS lif_friend.
  PRIVATE SECTION.
    CLASS-METHODS static_method RETURNING VALUE(rv_val) TYPE i.
ENDCLASS.

CLASS lcl_bar IMPLEMENTATION.
  METHOD static_method.
  ENDMETHOD.
ENDCLASS.

CLASS lcl_friend DEFINITION.
  PUBLIC SECTION.
    INTERFACES lif_friend.
    METHODS run.
ENDCLASS.

CLASS lcl_friend IMPLEMENTATION.
  METHOD run.
    DATA(lv_val) = lcl_bar=>static_method( ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equals(undefined);
  });

  it("protected method, called from subclass", () => {
    const abap = `
CLASS lcl_bar DEFINITION.
  PROTECTED SECTION.
    CLASS-METHODS static_method RETURNING VALUE(rv_val) TYPE i.
ENDCLASS.

CLASS lcl_bar IMPLEMENTATION.
  METHOD static_method.
  ENDMETHOD.
ENDCLASS.

CLASS lcl_sub DEFINITION INHERITING FROM lcl_bar.
  PUBLIC SECTION.
    METHODS run.
ENDCLASS.

CLASS lcl_sub IMPLEMENTATION.
  METHOD run.
    DATA(lv_val) = lcl_bar=>static_method( ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equals(undefined);
  });

  it("inherited protected method, called from local friend testclass", () => {
    const sup = `
CLASS zcl_super DEFINITION PUBLIC CREATE PUBLIC.
  PROTECTED SECTION.
    METHODS instance_method.
ENDCLASS.

CLASS zcl_super IMPLEMENTATION.
  METHOD instance_method.
  ENDMETHOD.
ENDCLASS.`;
    const clas = `
CLASS zcl_sdfsdf DEFINITION PUBLIC INHERITING FROM zcl_super CREATE PUBLIC.
ENDCLASS.

CLASS zcl_sdfsdf IMPLEMENTATION.
ENDCLASS.`;
    const test = `
CLASS ltcl_test DEFINITION DEFERRED.
CLASS zcl_sdfsdf DEFINITION LOCAL FRIENDS ltcl_test.

CLASS ltcl_test DEFINITION FINAL FOR TESTING RISK LEVEL HARMLESS DURATION SHORT.
  PRIVATE SECTION.
    METHODS test01 FOR TESTING.
ENDCLASS.

CLASS ltcl_test IMPLEMENTATION.
  METHOD test01.
    DATA lo_ref TYPE REF TO zcl_sdfsdf.
    CREATE OBJECT lo_ref.
    lo_ref->instance_method( ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runMulti([
      {filename: "zcl_super.clas.abap", contents: sup},
      {filename: "zcl_sdfsdf.clas.abap", contents: clas},
      {filename: "zcl_sdfsdf.clas.testclasses.abap", contents: test}]);
    expect(issues[0]?.getMessage()).to.equals(undefined);
  });

  it("protected method, called via me and super from subclass", () => {
    const abap = `
CLASS lcl_bar DEFINITION.
  PROTECTED SECTION.
    METHODS instance_method.
ENDCLASS.

CLASS lcl_bar IMPLEMENTATION.
  METHOD instance_method.
  ENDMETHOD.
ENDCLASS.

CLASS lcl_sub DEFINITION INHERITING FROM lcl_bar.
  PUBLIC SECTION.
    METHODS run.
  PROTECTED SECTION.
    METHODS instance_method REDEFINITION.
ENDCLASS.

CLASS lcl_sub IMPLEMENTATION.
  METHOD run.
    instance_method( ).
    me->instance_method( ).
  ENDMETHOD.
  METHOD instance_method.
    super->instance_method( ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equals(undefined);
  });

  it("private method, called from own class via me", () => {
    const abap = `
CLASS lcl_bar DEFINITION.
  PUBLIC SECTION.
    METHODS run.
  PRIVATE SECTION.
    METHODS instance_method.
ENDCLASS.

CLASS lcl_bar IMPLEMENTATION.
  METHOD instance_method.
  ENDMETHOD.
  METHOD run.
    instance_method( ).
    me->instance_method( ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equals(undefined);
  });

  it("private method, called from testclass without friends, expect error", () => {
    const clas = `
CLASS zcl_sdfsdf DEFINITION PUBLIC CREATE PUBLIC.
  PRIVATE SECTION.
    CLASS-METHODS static_method RETURNING VALUE(rv_val) TYPE i.
ENDCLASS.

CLASS zcl_sdfsdf IMPLEMENTATION.
  METHOD static_method.
  ENDMETHOD.
ENDCLASS.`;
    const test = `
CLASS ltcl_test DEFINITION FINAL FOR TESTING RISK LEVEL HARMLESS DURATION SHORT.
  PRIVATE SECTION.
    METHODS test01 FOR TESTING.
ENDCLASS.

CLASS ltcl_test IMPLEMENTATION.
  METHOD test01.
    DATA(lv_val) = zcl_sdfsdf=>static_method( ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runMulti([
      {filename: "zcl_sdfsdf.clas.abap", contents: clas},
      {filename: "zcl_sdfsdf.clas.testclasses.abap", contents: test}]);
    expect(issues[0]?.getMessage()).to.equal(`Method "static_method" is private and cannot be accessed`);
  });

  it("INSERT, ok", () => {
    const abap = `
TYPES: BEGIN OF ty_cedi,
             werks TYPE werks_d,
             lgort TYPE lgort_d,
           END OF ty_cedi.

TYPES: BEGIN OF ty_t001l,
             werks TYPE werks_d,
             lgort TYPE lgort_d,
             lgobe TYPE lgobe,
           END OF ty_t001l.

TYPES tt_cedi TYPE SORTED TABLE OF ty_cedi WITH UNIQUE KEY table_line.
DATA lt_cedi TYPE tt_cedi.

INSERT VALUE ty_t001l( werks = 22
                       lgort = 22 ) INTO TABLE lt_cedi.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("instantiation outside of private", () => {
    const abap = `
CLASS lcl_test DEFINITION CREATE PRIVATE.
  PUBLIC SECTION.
    METHODS get_data RETURNING VALUE(re_data) TYPE string.
ENDCLASS.

CLASS lcl_test IMPLEMENTATION.
  METHOD get_data.
    re_data = 'Hello'.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  DATA lo_obj_instance TYPE REF TO lcl_test.
*-------->> below object instantiation should give a syntax error, as class is defined as private.
  CREATE OBJECT lo_obj_instance.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.contain("class is defined as private");
  });

  it("instantiation private ok", () => {
    const abap = `
CLASS lcl_test DEFINITION CREATE PRIVATE.
  PUBLIC SECTION.
    METHODS get_data RETURNING VALUE(re_data) TYPE string.
ENDCLASS.

CLASS lcl_test IMPLEMENTATION.
  METHOD get_data.
    DATA lo_obj_instance TYPE REF TO lcl_test.
    re_data = 'Hello'.
    CREATE OBJECT lo_obj_instance.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("instantiation private ok, friends deferred", () => {
    const abap = `
CLASS something DEFINITION DEFERRED.

CLASS priv DEFINITION CREATE PRIVATE FRIENDS something.
ENDCLASS.
CLASS priv IMPLEMENTATION.
ENDCLASS.

CLASS something DEFINITION.
  PUBLIC SECTION.
    METHODS bar.
ENDCLASS.
CLASS something IMPLEMENTATION.
  METHOD bar.
    DATA ref TYPE REF TO priv.
    CREATE OBJECT ref.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("instantiation private ok, friends sequenced defs", () => {
    const abap = `
CLASS something DEFINITION.
  PUBLIC SECTION.
    METHODS bar.
ENDCLASS.

CLASS priv DEFINITION CREATE PRIVATE FRIENDS something.
ENDCLASS.
CLASS priv IMPLEMENTATION.
ENDCLASS.

CLASS something IMPLEMENTATION.
  METHOD bar.
    DATA ref TYPE REF TO priv.
    CREATE OBJECT ref.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("error if friend class does not exist, CREATE PRIVATE", () => {
    const abap = `
CLASS cl_http_entity DEFINITION PUBLIC CREATE PRIVATE GLOBAL FRIENDS ycsdf.
ENDCLASS.
CLASS cl_http_entity IMPLEMENTATION.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.contain("YCSDF does not exist");
  });

  it("Moveable, ok", () => {
    const abap = `
TYPES: BEGIN OF ty_cedi,
         werks TYPE werks_d,
         lgort TYPE lgort_d,
       END OF ty_cedi.

TYPES: BEGIN OF ty_t001l,
         werks TYPE werks_d,
         lgort TYPE lgort_d,
         lgobe TYPE lgobe,
       END OF ty_t001l.

DATA foo1 TYPE ty_cedi.
DATA foo2 TYPE ty_t001l.

foo1 = foo2.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("COMMON PART, RANGES", () => {
    const abap = `
DATA BEGIN OF COMMON PART foobar.
RANGES r_ekorg FOR eine-ekorg.
DATA END OF COMMON PART.

CLEAR r_ekorg.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("COMMON PART, SELECT-OPTIONS", () => {
    const abap = `
TABLES eine.

DATA BEGIN OF COMMON PART foobar.
SELECT-OPTIONS i_esokz FOR eine-esokz.
DATA END OF COMMON PART.

CLEAR i_esokz.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("COMMON PART, PARAMETERS", () => {
    const abap = `
DATA BEGIN OF COMMON PART foobar.
PARAMETERS ppp TYPE i.
DATA END OF COMMON PART.

CLEAR ppp.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("inline with generic fs", () => {
    const abap = `
FIELD-SYMBOLS <any> TYPE any.
DATA foo TYPE i.
DATA(val) = foo * <any>.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("inline with generic fs, other way around", () => {
    const abap = `
FIELD-SYMBOLS <any> TYPE any.
DATA foo TYPE i.
DATA(val) = <any> * foo.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("error if using generic", () => {
    const abap = `
FIELD-SYMBOLS <any> TYPE any.
DATA(val) = <any>.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.include("generic");
  });

  it("identical EVENTS name", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    EVENTS foo.
    EVENTS foo.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.include("already defined");
  });

  it("identical EVENTS name, with parameters", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    EVENTS button_click
      EXPORTING
        VALUE(es_col_id) TYPE lvc_s_col OPTIONAL
        VALUE(es_row_no) TYPE lvc_s_roid OPTIONAL.
    EVENTS button_click
      EXPORTING
        VALUE(es_col_id) TYPE lvc_s_col OPTIONAL
        VALUE(es_row_no) TYPE lvc_s_roid OPTIONAL.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0]?.getMessage()).to.include("already defined");
  });

  it("EVENTS and METHODS with same name", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    EVENTS foo.
    METHODS foo.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD foo.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0]?.getMessage()).to.include("already defined");
  });

  it("EVENTS and DATA with same name", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    DATA foo TYPE i.
    EVENTS foo.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0]?.getMessage()).to.include("already defined");
  });

  it("EVENTS and TYPES with same name", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    TYPES foo TYPE i.
    EVENTS foo.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0]?.getMessage()).to.include("already defined");
  });

  it("EVENTS with unique name, no error", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    DATA bar TYPE i.
    TYPES moo TYPE i.
    EVENTS foo.
    METHODS boo.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD boo.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(0);
  });

  it("identical EVENTS name in interface", () => {
    const abap = `
INTERFACE zif_foobar PUBLIC.
  EVENTS button_click
    EXPORTING
      VALUE(es_col_id) TYPE lvc_s_col OPTIONAL
      VALUE(es_row_no) TYPE lvc_s_roid OPTIONAL.
  EVENTS button_click
    EXPORTING
      VALUE(es_col_id) TYPE lvc_s_col OPTIONAL
      VALUE(es_row_no) TYPE lvc_s_roid OPTIONAL.
ENDINTERFACE.`;
    const issues = runInterface(abap);
    expect(issues[0]?.getMessage()).to.include("already defined");
  });

  it("identical method parameter name in interface", () => {
    const abap = `
INTERFACE lif.
  METHODS get_header_field
    IMPORTING
      VALUE(rv_value) TYPE string
    RETURNING
      VALUE(rv_value) TYPE string.
ENDINTERFACE.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.include("already defined");
  });

  it("class type and method with same name", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    TYPES nucleotide_counts TYPE c LENGTH 1.
    METHODS nucleotide_counts.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0]?.getMessage()).to.include("already defined");
  });

  it("class data and method with same name", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    DATA nucleotide_counts TYPE c LENGTH 1.
    METHODS nucleotide_counts.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0]?.getMessage()).to.include("already defined");
  });

  it("method and structured type with same name, method first", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS get_field_association_scheme.
    TYPES: BEGIN OF get_field_association_scheme,
             int TYPE i,
           END OF get_field_association_scheme.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0]?.getMessage()).to.include("already defined");
  });

  it("Move is not compatible, its calculated", () => {
    const abap = `
DATA lv_bits TYPE i.
DATA lv_byte TYPE x LENGTH 1.
lv_bits = lv_byte BIT-AND lv_byte.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.include("Incompatible types");
  });

  it("Compare is not compatible, its calculated", () => {
    const abap = `
DATA lv_byte TYPE x LENGTH 1.
IF lv_byte BIT-AND lv_byte <> 0.
ENDIF.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.include("Incompatible types for comparison");
  });

  it("Compare is not compatible, its calculated, other way around", () => {
    const abap = `
DATA lv_byte TYPE x LENGTH 1.
IF 0 <> lv_byte BIT-AND lv_byte.
ENDIF.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.include("Incompatible types for comparison");
  });

  it("Compare is compatbile", () => {
    const abap = `
DATA lv_byte TYPE x LENGTH 1.
IF lv_byte <> 0.
ENDIF.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("CS operands must be character-like", () => {
    const abap = `
DATA lv_nul TYPE xstring.
DATA lv_payload TYPE xstring.
IF lv_payload CS lv_nul.
ENDIF.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0]?.getMessage()).to.equal("CS operands must be character-like (data type C, N, D, T, or STRING)");
  });

  it("CS operands allow clike and csequence", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS compare IMPORTING iv_clike TYPE clike iv_csequence TYPE csequence.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD compare.
    IF iv_clike CS iv_csequence.
    ENDIF.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(0);
  });

  it("ok string template format", () => {
    const abap = `write |\\\\\\n\\r\\t|.
write |\\\\xC2|.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, deref", () => {
    const abap = `TYPES: BEGIN OF row,
         bind_type TYPE string,
       END OF row.
TYPES tty TYPE STANDARD TABLE OF row WITH DEFAULT KEY.
DATA mt_attri TYPE REF TO tty.
DATA(lt_attri) = mt_attri->*.
DELETE lt_attri WHERE bind_type IS INITIAL.`;
    const issues = runProgram(abap, [], Release.v740sp08);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, deref hex", () => {
    const abap = `
TYPES ty TYPE x LENGTH 1.
DATA ix_ TYPE x LENGTH 1.
DATA lr_ TYPE REF TO ty.
DATA(lx_) = ix_ BIT-XOR lr_->*.`;
    const issues = runProgram(abap, [], Release.v740sp08);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("error, the zif_foo not found", () => {
    const abap = `
INTERFACE lif.
  ALIASES foo FOR zif_foo~bar.
ENDINTERFACE.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.contain("not found");
  });

  it("ok, WRITE ENUM", () => {
    const abap = `
TYPES: BEGIN OF ENUM ty_cache_policy STRUCTURE cache_policies,
         use_all,
         use_none,
       END OF ENUM ty_cache_policy STRUCTURE cache_policies.

DATA foo TYPE ty_cache_policy.
WRITE / cache_policies-use_all.
WRITE / foo.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("error, cannot be modified", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS foo IMPORTING bar TYPE i.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD foo.
    bar = 2.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap, [], Release.v740sp08);
    expect(issues[0]?.getMessage()).to.contain("cannot be modified");
  });

  it("error, cannot be modified, fm call", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS foo IMPORTING bar TYPE i.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD foo.
    CALL FUNCTION 'BAR'
      CHANGING
        moo = bar.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap, [], Release.v740sp08);
    expect(issues[0]?.getMessage()).to.contain("cannot be modified");
  });

  it("foo is not structured", () => {
    const abap = `
DATA foo TYPE i.
DATA: BEGIN OF structure,
        field TYPE i,
      END OF structure.
structure-field = foo-nonfield.`;
    const issues = runProgram(abap, [], Release.v740sp08);
    expect(issues[0]?.getMessage()).to.contain("FOO is not structured");
  });

  it("ok, its VALUEd", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS foo IMPORTING VALUE(bar) TYPE i.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD foo.
    bar = 2.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap, [], Release.v740sp08);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("bad string template format", () => {
    const abap = `write |\\xC2|.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.include("Invalid escape sequence");
  });

  it("UPDATE database table with bad WHERE field reference", () => {
    const prog = `UPDATE ztab SET value1 = value1 + 1 WHERE badfield = 'abc'.`;
    const issues = runMulti([
      {filename: "ztab.tabl.xml", contents: ztab},
      {filename: "zfoobar.prog.abap", contents: prog},
    ]);
    expect(issues[0]?.getMessage()).to.include("not found");
  });

  it("UPDATE database table with bad SET field reference", () => {
    const prog = `UPDATE ztab SET badvalue = 1 WHERE field1 = 'abc'.`;
    const issues = runMulti([
      {filename: "ztab.tabl.xml", contents: ztab},
      {filename: "zfoobar.prog.abap", contents: prog},
    ]);
    expect(issues[0]?.getMessage()).to.include("not found");
  });

  it("function module global parameters", () => {
    const xml = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_FUGR" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <AREAT>global</AREAT>
   <INCLUDES>
    <SOBJ_NAME>LZGLOBALFMF01</SOBJ_NAME>
    <SOBJ_NAME>LZGLOBALFMTOP</SOBJ_NAME>
    <SOBJ_NAME>SAPLZGLOBALFM</SOBJ_NAME>
   </INCLUDES>
   <FUNCTIONS>
    <item>
     <FUNCNAME>ZGLOBALPARAM</FUNCNAME>
     <GLOBAL_FLAG>X</GLOBAL_FLAG>
     <SHORT_TEXT>sdfsdsdf</SHORT_TEXT>
     <IMPORT>
      <RSIMP>
       <PARAMETER>INPUT</PARAMETER>
       <TYP>STRING</TYP>
      </RSIMP>
     </IMPORT>
     <DOCUMENTATION>
      <RSFDO>
       <PARAMETER>INPUT</PARAMETER>
       <KIND>P</KIND>
      </RSFDO>
     </DOCUMENTATION>
    </item>
   </FUNCTIONS>
  </asx:values>
 </asx:abap>
</abapGit>`;

    const code = `FUNCTION zglobalparam.
*"----------------------------------------------------------------------
*"*"Global Interface:
*"  IMPORTING
*"     VALUE(INPUT) TYPE  STRING
*"----------------------------------------------------------------------

  PERFORM foobar.

ENDFUNCTION.`;

    const xml2 = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <PROGDIR>
    <NAME>SAPLZGLOBALFM</NAME>
    <DBAPL>S</DBAPL>
    <DBNA>D$</DBNA>
    <SUBC>F</SUBC>
    <APPL>S</APPL>
    <RLOAD>E</RLOAD>
    <FIXPT>X</FIXPT>
    <LDBNAME>D$S</LDBNAME>
    <UCCHECK>X</UCCHECK>
   </PROGDIR>
  </asx:values>
 </asx:abap>
</abapGit>`;

    const toptop = `
INCLUDE LZGLOBALFMTOP.
INCLUDE LZGLOBALFMUXX.

INCLUDE lzglobalfmf01.`;

    const topxml = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <PROGDIR>
    <NAME>LZGLOBALFMTOP</NAME>
    <DBAPL>S</DBAPL>
    <DBNA>D$</DBNA>
    <SUBC>I</SUBC>
    <APPL>S</APPL>
    <FIXPT>X</FIXPT>
    <LDBNAME>D$S</LDBNAME>
    <UCCHECK>X</UCCHECK>
   </PROGDIR>
  </asx:values>
 </asx:abap>
</abapGit>`;

    const toptopabap = `FUNCTION-POOL ZGLOBALFM.`;

    const localxml = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <PROGDIR>
    <NAME>LZGLOBALFMF01</NAME>
    <SUBC>I</SUBC>
    <APPL>S</APPL>
    <RLOAD>E</RLOAD>
    <UCCHECK>X</UCCHECK>
   </PROGDIR>
   <TPOOL>
    <item>
     <ID>R</ID>
     <ENTRY>Include LZGLOBALFMF01</ENTRY>
     <LENGTH>21</LENGTH>
    </item>
   </TPOOL>
  </asx:values>
 </asx:abap>
</abapGit>`;

    const localabap = `FORM foobar.
  CLEAR input.
ENDFORM.`;

    const issues = runMulti([
      {filename: "zglobalfm.fugr.xml", contents: xml},
      {filename: "zglobalfm.fugr.lzglobalfmf01.abap", contents: localabap},
      {filename: "zglobalfm.fugr.lzglobalfmf01.xml", contents: localxml},
      {filename: "zglobalfm.fugr.saplzglobalfm.abap", contents: toptop},
      {filename: "zglobalfm.fugr.lzglobalfmtop.abap", contents: toptopabap},
      {filename: "zglobalfm.fugr.lzglobalfmtop.xml", contents: topxml},
      {filename: "zglobalfm.fugr.saplzglobalfm.xml", contents: xml2},
      {filename: "zglobalfm.fugr.zglobalparam.abap", contents: code}]);
    expect(issues[0]?.getMessage()).to.equals(undefined);
  });

  it("ok, lines() on table attribute with empty key as method parameter", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    DATA mt_items TYPE STANDARD TABLE OF string WITH EMPTY KEY.
    CLASS-METHODS foo IMPORTING iv TYPE i.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD foo.
  ENDMETHOD.
ENDCLASS.
DATA(lo_obj) = NEW lcl( ).
lcl=>foo( lines( lo_obj->mt_items ) ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equals(undefined);
  });

  it("ok, standard table", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS bar
      IMPORTING foo TYPE STANDARD TABLE.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD bar.
    DATA lt_tab TYPE STANDARD TABLE OF i WITH EMPTY KEY.
    bar( lt_tab ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equals(undefined);
  });

  it("ok, split", () => {
    const abap = `
TYPES ty_stack TYPE STANDARD TABLE OF i WITH EMPTY KEY.
DATA result TYPE ty_stack.
DATA cards TYPE string.
SPLIT cards AT space INTO TABLE DATA(strings).
result = strings.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equals(undefined);
  });

  it("ok another, split", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    TYPES ty_str TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
    METHODS bar IMPORTING foo TYPE ty_str.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD bar.
    DATA cards TYPE string.
    SPLIT cards AT space INTO TABLE DATA(strings).
    bar( strings ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equals(undefined);
  });

  it("SPLIT, expect error", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    TYPES ty_str TYPE STANDARD TABLE OF string WITH EMPTY KEY.
    METHODS bar IMPORTING foo TYPE ty_str.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD bar.
    DATA cards TYPE string.
    SPLIT cards AT space INTO TABLE DATA(strings).
    bar( strings ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.contain("not compatible");
  });

  it("Method string into char", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    TYPES ty TYPE c LENGTH 4.
    METHODS update IMPORTING foo TYPE ty.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD update.
    DATA str TYPE string.
    update( str ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.contain("not compatible");
  });

  it("not possible to have name with only digits", () => {
    const abap = `DATA 2345 TYPE c LENGTH 1.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.contain("not possible to have a name with only digits");
  });

  it("not possible to have name with only digits, constants", () => {
    const abap = `CONSTANTS 9034 TYPE abap_bool VALUE abap_true.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.contain("not possible to have a name with only digits");
  });

  it("but this is okay", () => {
    const abap = `
CONSTANTS: BEGIN OF foo,
             0 TYPE string VALUE '0',
             3 TYPE string VALUE '3',
           END OF foo.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("and this, but this is okay", () => {
    const abap = `
DATA: BEGIN OF hex,
        01 TYPE x LENGTH 1,
        11 TYPE x LENGTH 1,
      END   OF hex.
CLEAR hex-01.
CLEAR hex-11.
WRITE hex-01.
WRITE hex-11.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("but error in OO context", () => {
    const abap = `
INTERFACE lif.
  CONSTANTS: BEGIN OF foo,
               0 TYPE string VALUE '0',
               3 TYPE string VALUE '3',
             END OF foo.
ENDINTERFACE.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.contain("not possible to have a name with only digits");
  });

  it("ok, boolc result into char", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    TYPES ty TYPE c LENGTH 4.
    METHODS update IMPORTING foo TYPE ty.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD update.
    update( boolc( 1 = 2 ) ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, concat result into char", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    TYPES ty TYPE c LENGTH 4.
    METHODS update IMPORTING foo TYPE ty.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD update.
    update( 'foo' && 'bar' ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok another more, split", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    TYPES ty_str TYPE STANDARD TABLE OF string.
    METHODS bar IMPORTING foo TYPE ty_str.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD bar.
    DATA cards TYPE string.
    SPLIT cards AT space INTO TABLE DATA(strings).
    bar( strings ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equals(undefined);
  });

  it("SELECT INLINE, expect error", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    TYPES tytt TYPE STANDARD TABLE OF t100 WITH DEFAULT KEY.
    METHODS bar IMPORTING foo TYPE tytt.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD bar.
    SELECT * FROM t100 INTO TABLE @DATA(lt_t100) UP TO 100 ROWS.
    bar( lt_t100 ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.contain("not compatible");
  });

  it("SELECT INTO CORRESPONDING FIELDS OF TABLE @DATA, error, #1772", () => {
    const abap = `
SELECT * FROM t100 INTO CORRESPONDING FIELDS OF TABLE @DATA(lt_t100).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.contain("INTO CORRESPONDING");
  });

  it("SELECT INTO CORRESPONDING FIELDS OF TABLE @DATA, error at v750 too, #1772", () => {
    const abap = `
SELECT * FROM t100 INTO CORRESPONDING FIELDS OF TABLE @DATA(lt_t100).`;
    const issues = runProgram(abap, [], Release.v750);
    expect(issues[0]?.getMessage()).to.contain("INTO CORRESPONDING");
  });

  it("SELECT INTO CORRESPONDING FIELDS OF TABLE @DATA, error in Cloud, #1772", () => {
    const abap = `
SELECT * FROM t100 INTO CORRESPONDING FIELDS OF TABLE @DATA(lt_t100).`;
    const issues = runProgram(abap, [], undefined, undefined, LanguageVersion.Cloud);
    expect(issues[0]?.getMessage()).to.contain("INTO CORRESPONDING");
  });

  it("SELECT field list INTO CORRESPONDING FIELDS OF TABLE @DATA, error, #1772", () => {
    const abap = `
SELECT msgnr, text FROM t100 INTO CORRESPONDING FIELDS OF TABLE @DATA(lt_t100).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.contain("INTO CORRESPONDING");
  });

  it("SELECT APPENDING CORRESPONDING FIELDS OF TABLE @DATA, error, #1772", () => {
    const abap = `
SELECT * FROM t100 APPENDING CORRESPONDING FIELDS OF TABLE @DATA(lt_t100).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.contain("INTO CORRESPONDING");
  });

  it("SELECT SINGLE INTO CORRESPONDING FIELDS OF @DATA, error, #1772", () => {
    const abap = `
SELECT SINGLE * FROM t100 INTO CORRESPONDING FIELDS OF @DATA(ls_t100).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.contain("INTO CORRESPONDING");
  });

  it("SELECT INTO CORRESPONDING FIELDS OF TABLE @FINAL, error, #1772", () => {
    const abap = `
SELECT * FROM t100 INTO CORRESPONDING FIELDS OF TABLE @FINAL(lt_t100).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.contain("INTO CORRESPONDING");
  });

  it("SELECT INTO CORRESPONDING FIELDS OF TABLE @DATA, declared, no follow-up error, #1772", () => {
    const abap = `
SELECT * FROM t100 INTO CORRESPONDING FIELDS OF TABLE @DATA(lt_t100).
LOOP AT lt_t100 INTO DATA(ls_t100).
ENDLOOP.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(1);
  });

  it("SELECT SINGLE INTO CORRESPONDING FIELDS OF declared structure, ok, #1772", () => {
    const abap = `
DATA ls_t100 TYPE t100.
SELECT SINGLE * FROM t100 INTO CORRESPONDING FIELDS OF @ls_t100.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("TYPE int8, below 7.50", () => {
    const abap = `
DATA lv_big TYPE int8.`;
    const issues = runProgram(abap, [], Release.v702);
    expect(issues[0]?.getMessage()).to.contain("requires 7.50");
  });

  it("TYPES int8 component, below 7.50", () => {
    const abap = `
TYPES: BEGIN OF ty_s,
         big TYPE int8,
       END OF ty_s.`;
    const issues = runProgram(abap, [], Release.v740sp08);
    expect(issues[0]?.getMessage()).to.contain("requires 7.50");
  });

  it("TYPE int8, 7.50", () => {
    const abap = `
DATA lv_big TYPE int8.`;
    const issues = runProgram(abap, [], Release.v750);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("TYPE int8, open-abap", () => {
    const abap = `
DATA lv_big TYPE int8.`;
    const issues = runProgram(abap, [], Release["open-abap"]);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("TYPE int8, no version set", () => {
    const abap = `
DATA lv_big TYPE int8.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("SELECT INTO TABLE @DATA, below 7.55, ok", () => {
    const abap = `
SELECT * FROM t100 INTO TABLE @DATA(lt_t100).`;
    const issues = runProgram(abap, [], Release.v750);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("SELECT INTO CORRESPONDING FIELDS OF TABLE, declared target, below 7.55, ok", () => {
    const abap = `
DATA lt_t100 TYPE STANDARD TABLE OF t100 WITH EMPTY KEY.
SELECT * FROM t100 INTO CORRESPONDING FIELDS OF TABLE @lt_t100.`;
    const issues = runProgram(abap, [], Release.v750);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("SELECT INLINE, ok", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    TYPES tytt TYPE STANDARD TABLE OF t100 WITH EMPTY KEY.
    METHODS bar IMPORTING foo TYPE tytt.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD bar.
    SELECT * FROM t100 INTO TABLE @DATA(lt_t100) UP TO 100 ROWS.
    bar( lt_t100 ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, TYPE TABLE", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS get
      EXPORTING
        !e_return TYPE bapiret2_t.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD get.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  DATA lt_return TYPE TABLE OF bapiret2.
  lcl=>get( IMPORTING e_return = lt_return ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, TYPE TABLE 2", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    TYPES tytt TYPE TABLE OF bapiret2.
    CLASS-METHODS get
      EXPORTING
        !e_return TYPE tytt.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD get.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  DATA lt_return TYPE TABLE OF bapiret2.
  lcl=>get( IMPORTING e_return = lt_return ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, TYPE TABLE 3", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    TYPES tytt TYPE STANDARD TABLE OF bapiret2.
    CLASS-METHODS get
      EXPORTING
        !e_return TYPE tytt.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD get.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  DATA lt_return TYPE TABLE OF bapiret2.
  lcl=>get( IMPORTING e_return = lt_return ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, TYPE TABLE 4", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    TYPES tytt TYPE STANDARD TABLE OF bapiret2 WITH DEFAULT KEY.
    CLASS-METHODS get
      EXPORTING
        !e_return TYPE tytt.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD get.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  DATA lt_return TYPE TABLE OF bapiret2.
  lcl=>get( IMPORTING e_return = lt_return ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, move different types", () => {
    const abap = `
DATA var1 TYPE STANDARD TABLE OF bapiret2 WITH EMPTY KEY.
DATA var2 TYPE STANDARD TABLE OF bapiret2 WITH DEFAULT KEY.
DATA var3 TYPE STANDARD TABLE OF bapiret2.
DATA var4 TYPE TABLE OF bapiret2.
var4 = var1.
var4 = var2.
var4 = var3.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, dashed begin of", () => {
    const abap = `
DATA BEGIN OF s_tab.
DATA foo TYPE i.
DATA END OF s_tab.

DATA BEGIN OF s_tab-old.
DATA foo TYPE i.
DATA END OF s_tab-old.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, generic", () => {
    const abap = `
FORM format CHANGING p_imp_net TYPE c.
  IF p_imp_net+11(1) = '-'.
  ENDIF.
ENDFORM.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("error, TYPE TABLE", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    TYPES tytt TYPE STANDARD TABLE OF bapiret2 WITH EMPTY KEY.
    CLASS-METHODS get
      EXPORTING
        !e_return TYPE tytt.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD get.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  DATA lt_return TYPE TABLE OF bapiret2.
  lcl=>get( IMPORTING e_return = lt_return ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.contain("not compatible");
  });

  it("error, TYPE TABLE CHANGING", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    TYPES tytt TYPE STANDARD TABLE OF bapiret2 WITH EMPTY KEY.
    CLASS-METHODS get
      CHANGING
        !e_return TYPE tytt.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD get.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  DATA lt_return TYPE STANDARD TABLE OF bapiret2 WITH DEFAULT KEY.
  lcl=>get( CHANGING e_return = lt_return ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.contain("not compatible");
  });

  it("ok, TYPE STANDARD TABLE", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS get
      EXPORTING
        !e_return TYPE bapiret2_t.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD get.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  DATA lt_return TYPE STANDARD TABLE OF bapiret2.
  lcl=>get( IMPORTING e_return = lt_return ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("TEXT used as default value", () => {
    const abap = `
CLASS zfoo DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS:
      foo IMPORTING bar TYPE csequence DEFAULT TEXT-001.
ENDCLASS.

CLASS zfoo IMPLEMENTATION.
  METHOD foo.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, generic table input", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    TYPES: BEGIN OF ty,
             sel TYPE string,
           END OF ty.
    TYPES tttty TYPE STANDARD TABLE OF ty WITH EMPTY KEY.

    METHODS bar
      CHANGING
        ttab TYPE table.
    METHODS foo
      IMPORTING
        blah TYPE tttty.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD bar.
    foo( ttab ).
  ENDMETHOD.

  METHOD foo.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, generic table input 2", () => {
    const abap = `
TYPES: BEGIN OF ty,
         bar TYPE i,
       END OF ty.
TYPES ty_tt TYPE STANDARD TABLE OF ty WITH EMPTY KEY .

CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS foobar
      EXPORTING
        VALUE(im) TYPE ty_tt.
    METHODS another
      CHANGING
        VALUE(ch) TYPE table.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD foobar.
  ENDMETHOD.
  METHOD another.
    foobar( IMPORTING im = ch ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, SELECT AS", () => {
    const abap = `
    select FIELD1, field1 as BAR
      from ztab
      into table @data(LT_tab)
      where field1 = 'FOO'.
    loop at lt_tab into data(ls_tab).
      write: / ls_tab-field1, ls_tab-bar.
    endloop.`;
    const issues = runMulti([
      {filename: "ztab.tabl.xml", contents: ztab},
      {filename: "zfoobar.prog.abap", contents: abap},
    ]);
    expect(issues[0]?.getMessage()).to.equals(undefined);
  });

  it("ok, CONV to generic", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS log_add IMPORTING msgv2 TYPE any.
    METHODS test.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD log_add.
  ENDMETHOD.
  METHOD test.
    DATA bar TYPE c LENGTH 2.
* just a warning about redundant conversion,
    log_add( msgv2 = CONV #( bar ) ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, dashed parameter names", () => {
    const abap = `
PARAMETERS p-tcode LIKE syst-tcode DEFAULT 'ABC'.
PARAMETERS p-clas AS CHECKBOX.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, SELECT IN subselect", () => {
    const abap = `
DATA rt TYPE also_voided.
SELECT foo, bar
  FROM voided1 JOIN t001w ON voided1~locnr = t001w~kunnr
  APPENDING TABLE @rt
  WHERE t001w~werks IN ( SELECT werks FROM voided2 WHERE sdffsd EQ @abap_true ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("error, SELECT IN subselect checks source", () => {
    const abap = `
DATA rt TYPE also_voided.
SELECT foo, bar
  FROM voided1 JOIN t001w ON voided1~locnr = t001w~kunnr
  APPENDING TABLE @rt
  WHERE t001w~werks IN ( SELECT werks FROM voided2 WHERE sdffsd EQ @does_not_exist ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.contain(`"does_not_exist" not found`);
  });

  it("ok, field list length", () => {
    const abap = `
DATA foo TYPE i.
DATA bar TYPE i.
SELECT MAX( foo ) MAX( bar )
       INTO (foo, bar)
       FROM tab
       WHERE field EQ 2
       GROUP BY foo.
ENDSELECT.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, arithmetic with byte fields and table expressions", () => {
    const abap = `
DATA byte_a TYPE x LENGTH 1 VALUE '02'.
DATA byte_b TYPE x LENGTH 1 VALUE '03'.
DATA lt_acc TYPE STANDARD TABLE OF i WITH EMPTY KEY.
APPEND 0 TO lt_acc.
lt_acc[ 1 ] = lt_acc[ 1 ] + byte_a * byte_b.
ASSERT lt_acc[ 1 ] = 6.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("error, empty character literal for xstring parameter", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS moo IMPORTING bar TYPE xstring.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD moo.
    moo( '' ).      " expect error here
    moo( 'AA' ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(1);
  });

  it("error, string concatenation not compatible with xsequence parameter", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS moo IMPORTING bar TYPE xsequence.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD moo.
    DATA var1 TYPE xstring.
    DATA var2 TYPE xstring.
    moo( var1 && var2 ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0]?.getMessage()).to.contain("not compatible");
  });

  it("not possible: xstring offset/length in method parameter", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS foo IMPORTING bar TYPE xsequence.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD foo.
    DATA lv TYPE xstring.
    foo( lv+1 ).
    foo( lv(1) ).
    foo( lv+1(1) ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.contain('Offsets or lengths cannot be specified for fields of type "STRING" or "XSTRING" in the current statement');
    expect(issues[1]?.getMessage()).to.contain('Offsets or lengths cannot be specified for fields of type "STRING" or "XSTRING" in the current statement');
    expect(issues[2]?.getMessage()).to.contain('Offsets or lengths cannot be specified for fields of type "STRING" or "XSTRING" in the current statement');
  });

  it("not possible: xstring offset/length in method parameter, with name", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS foo IMPORTING bar TYPE xsequence.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD foo.
    DATA lv TYPE xstring.
    foo( bar = lv+1 ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.contain('Offsets or lengths cannot be specified for fields of type "STRING" or "XSTRING" in the current statement');
  });

  it("possible, built in method", () => {
    const abap = `
DATA str TYPE string.
WRITE / to_upper( str(4) ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("okay if the value is calculated", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS foo IMPORTING bar TYPE clike.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD foo.
    DATA lv TYPE string.
    foo( lv+1 && lv(1) ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("DATA name too long", () => {
    const abap = `DATA token_shift_right_unsigned_assign1 TYPE i VALUE 74.`;
    const issues = runProgram(abap);
    const message = issues[0]?.getMessage();
    expect(message).to.not.equal(undefined);
    expect(message).to.include("too long");
    expect(message).to.include("token_shift_right_unsigned_assign1");
  });

  it("CONSTANTS name too long", () => {
    const abap = `CONSTANTS token_shift_right_unsigned_assign2 TYPE i VALUE 74.`;
    const issues = runProgram(abap);
    const message = issues[0]?.getMessage();
    expect(message).to.not.equal(undefined);
    expect(message).to.include("too long");
    expect(message).to.include("token_shift_right_unsigned_assign2");
  });

  it("inline DATA name too long", () => {
    const abap = `DATA(lv_set_proto_constructable_base) = abap_false.`;
    const issues = runProgram(abap);
    const message = issues[0]?.getMessage();
    expect(message).to.not.equal(undefined);
    expect(message).to.include("too long");
    expect(message).to.include("lv_set_proto_constructable_base");
  });

  it("inline FIELD-SYMBOL name too long", () => {
    const abap = `
DATA tab TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
LOOP AT tab ASSIGNING FIELD-SYMBOL(<lv_set_proto_constructable_ba>).
ENDLOOP.`;
    const issues = runProgram(abap);
    const message = issues[0]?.getMessage();
    expect(message).to.not.equal(undefined);
    expect(message).to.include("too long");
    expect(message).to.include("<lv_set_proto_constructable_ba>");
  });

  it("inline FIELD-SYMBOL name, 30 characters, ok", () => {
    const abap = `
DATA tab TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
LOOP AT tab ASSIGNING FIELD-SYMBOL(<lv_set_proto_constructable_b>).
ENDLOOP.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("FIELD-SYMBOLS name too long", () => {
    const abap = `FIELD-SYMBOLS <lv_set_proto_constructable_ba> TYPE i.`;
    const issues = runProgram(abap);
    const message = issues[0]?.getMessage();
    expect(message).to.not.equal(undefined);
    expect(message).to.include("too long");
    expect(message).to.include("<lv_set_proto_constructable_ba>");
  });

  it("FIELD-SYMBOLS name, 30 characters, ok", () => {
    const abap = `FIELD-SYMBOLS <lv_set_proto_constructable_b> TYPE i.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("local class name too long", () => {
    const abap = `
CLASS lcl_failing_result_write_authority DEFINITION.
ENDCLASS.
CLASS lcl_failing_result_write_authority IMPLEMENTATION.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0]?.getMessage()).to.include("Class name \"lcl_failing_result_write_authority\" is too long");
  });

  it("INTERFACES can only be declared in public sections", () => {
    const abap = `
CLASS lcl DEFINITION.
  PRIVATE SECTION.
    INTERFACES if_bali_item_getter.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal("INTERFACES can only be declared in public sections");
  });

  it("REFRESH, not an internal table", () => {
    const abap = `DATA tab TYPE i.
REFRESH tab[].`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.contain("tab");
  });

  it("VALUE sy-datum is not a constant", () => {
    const abap = `DATA gv_date TYPE d VALUE sy-datum.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal("VALUE, sy-datum is not a constant");
  });

  it("VALUE sy-uzeit is not a constant", () => {
    const abap = `DATA gv_time TYPE t VALUE sy-uzeit.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal("VALUE, sy-uzeit is not a constant");
  });

  it("DATA VALUE accepts a literal", () => {
    const abap = `DATA lv_value TYPE i VALUE 1.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(0);
  });

  it("DATA VALUE accepts a declared constant", () => {
    const abap = `CONSTANTS lc_value TYPE i VALUE 1.\nDATA lv_value TYPE i VALUE lc_value.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(0);
  });

  it("DATA VALUE rejects a variable", () => {
    const abap = `DATA lv_start TYPE i VALUE 1.\nDATA lv_value TYPE i VALUE lv_start.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0]?.getMessage()).to.equal("VALUE, lv_start is not a constant");
  });

  it("DATA VALUE reports an unresolved name", () => {
    const abap = `DATA lv_value TYPE i VALUE lv_start.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0]?.getMessage()).to.equal(`"lv_start" not found, findTop`);
  });

  it("DATA VALUE rejects other system fields", () => {
    const abap = `DATA lv_index TYPE i VALUE sy-index.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal("VALUE, sy-index is not a constant");
  });

  it("CONSTANTS VALUE sy-repid", () => {
    const abap = `CONSTANTS c_repid LIKE sy-repid VALUE sy-repid.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(0);
  });

  it("DATA VALUE syst-repid", () => {
    const abap = `DATA lv_repid LIKE syst-repid VALUE syst-repid.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(0);
  });

  it("RADIOBUTTON GROUP name too long", () => {
    const abap = `
PARAMETERS p_red   RADIOBUTTON GROUP color DEFAULT 'X'.
PARAMETERS p_green RADIOBUTTON GROUP color.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal("Radio button group name too long, color");
  });

  it("ok, RADIOBUTTON GROUP name, 4 characters", () => {
    const abap = `
PARAMETERS p_red   RADIOBUTTON GROUP colr DEFAULT 'X'.
PARAMETERS p_green RADIOBUTTON GROUP colr.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("PERFORM USING, string not compatible with c", () => {
    const abap = `
FORM add_leaf USING iv_id TYPE c.
ENDFORM.

START-OF-SELECTION.
  DATA(lv_id) = |Psdf|.
  PERFORM add_leaf USING lv_id.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.contain("not compatible");
  });

  it("PERFORM CHANGING, string not compatible with c", () => {
    const abap = `
FORM add_leaf CHANGING cv_id TYPE c.
ENDFORM.

START-OF-SELECTION.
  DATA(lv_id) = |Psdf|.
  PERFORM add_leaf CHANGING lv_id.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.contain("not compatible");
  });

  it("ok, PERFORM CHANGING, c is generic", () => {
    const abap = `
FORM add_leaf CHANGING cv_id TYPE c.
ENDFORM.

START-OF-SELECTION.
  DATA lv_id TYPE c LENGTH 4.
  PERFORM add_leaf CHANGING lv_id.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, PERFORM USING, p and x are generic", () => {
    const abap = `
FORM add_leaf USING iv_packed TYPE p iv_hex TYPE x.
ENDFORM.

START-OF-SELECTION.
  DATA lv_packed TYPE p LENGTH 8 DECIMALS 2.
  DATA lv_hex TYPE x LENGTH 16.
  PERFORM add_leaf USING lv_packed lv_hex.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("PERFORM, too few parameters", () => {
    const abap = `
FORM add_leaf USING iv_a TYPE i iv_b TYPE i.
ENDFORM.

START-OF-SELECTION.
  DATA lv_a TYPE i.
  PERFORM add_leaf USING lv_a.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal("PERFORM, expected 2 USING/CHANGING parameters, found 1");
  });

  it("PERFORM, too many parameters", () => {
    const abap = `
FORM add_leaf USING iv_a TYPE i.
ENDFORM.

START-OF-SELECTION.
  DATA lv_a TYPE i.
  PERFORM add_leaf USING lv_a lv_a.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal("PERFORM, expected 1 USING/CHANGING parameters, found 2");
  });

  it("PERFORM, no parameters supplied", () => {
    const abap = `
FORM add_leaf USING iv_a TYPE i.
ENDFORM.

START-OF-SELECTION.
  PERFORM add_leaf.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal("PERFORM, expected 1 USING/CHANGING parameters, found 0");
  });

  it("PERFORM TABLES, wrong number of parameters", () => {
    const abap = `
FORM add_leaf TABLES it_tab1 it_tab2.
ENDFORM.

START-OF-SELECTION.
  DATA lt_tab TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
  PERFORM add_leaf TABLES lt_tab.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal("PERFORM, expected 2 TABLES parameters, found 1");
  });

  it("ok, PERFORM USING and CHANGING are interchangeable", () => {
    const abap = `
FORM add_leaf USING iv_a TYPE i CHANGING cv_b TYPE i.
ENDFORM.

START-OF-SELECTION.
  DATA lv_a TYPE i.
  DATA lv_b TYPE i.
  PERFORM add_leaf USING lv_a lv_b.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, PERFORM TABLES USING CHANGING", () => {
    const abap = `
FORM add_leaf TABLES it_tab USING iv_a TYPE i CHANGING cv_b TYPE i.
ENDFORM.

START-OF-SELECTION.
  DATA lt_tab TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
  DATA lv_a TYPE i.
  DATA lv_b TYPE i.
  PERFORM add_leaf TABLES lt_tab USING lv_a CHANGING lv_b.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("CREATE OBJECT, date not compatible with c length 8", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    TYPES ty TYPE c LENGTH 8.
    METHODS constructor IMPORTING bar TYPE ty.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD constructor.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  DATA ref TYPE REF TO lcl.
  DATA dat TYPE d.
  CREATE OBJECT ref
    EXPORTING
      bar = dat.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.contain("not compatible");
  });

  it("integer literal not compatible with c length 33", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    TYPES ty TYPE c LENGTH 33.
    CLASS-METHODS bar IMPORTING foo TYPE ty.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
ENDCLASS.

START-OF-SELECTION.
  lcl=>bar( foo = 0 ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.contain("not compatible");
  });

  it("ok, PERFORM passing structured FORM parameter", () => {
    const abap = `
TYPES: BEGIN OF ty_event_list,
         kunnr TYPE kunnr,
         matnr TYPE matnr,
         subrc TYPE sysubrc,
        END OF ty_event_list.

FORM inner USING pw_event_list TYPE ty_event_list.
  WRITE pw_event_list-kunnr.
ENDFORM.

FORM outer USING pw_event_list TYPE ty_event_list.
  PERFORM inner USING pw_event_list.
ENDFORM.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, PERFORM, program local table type", () => {
    const abap = `
TYPES ty TYPE STANDARD TABLE OF i WITH DEFAULT KEY.

START-OF-SELECTION.
  DATA lt TYPE ty.
  PERFORM main USING lt.

FORM main USING p TYPE ty.
ENDFORM.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("PERFORM, program local type, FORM defined after the PERFORM", () => {
    const abap = `
TYPES: BEGIN OF ty, f TYPE i, END OF ty.
TYPES: BEGIN OF ty2, f TYPE i, g TYPE i, END OF ty2.

START-OF-SELECTION.
  DATA ls TYPE ty2.
  PERFORM main USING ls.

FORM main USING p TYPE ty.
ENDFORM.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.contain("not compatible");
  });

  it("string not compatible with internal table", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    TYPES ty TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
    CLASS-METHODS bar IMPORTING foo TYPE ty.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD bar.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  DATA lv TYPE string.
  lcl=>bar( foo = lv ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.contain("not compatible");
  });

  it("PERFORM, program local type, not compatible", () => {
    const abap = `
TYPES: BEGIN OF ty, f TYPE i, END OF ty.

START-OF-SELECTION.
  DATA lv TYPE i.
  PERFORM main USING lv.

FORM main USING p TYPE ty.
ENDFORM.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.contain("not compatible");
  });

  it("string not compatible with data reference", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS bar IMPORTING foo TYPE REF TO data.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD bar.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  DATA lv TYPE string.
  lcl=>bar( foo = lv ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.contain("not compatible");
  });

  it("ok, PERFORM, FORM local type shadowing the program level type", () => {
// "main" refers to the program level "ty", not the one local to "caller"
    const abap = `
TYPES ty TYPE i.

FORM caller.
  TYPES ty TYPE string.
  DATA lv TYPE i.
  PERFORM main USING lv.
ENDFORM.

FORM main USING p TYPE ty.
ENDFORM.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("string not compatible with object reference", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS bar IMPORTING foo TYPE REF TO lcl.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD bar.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  DATA lv TYPE string.
  lcl=>bar( foo = lv ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.contain("not compatible");
  });

  it("error, ALIASES for method not existing in the referenced interface", () => {
    const abap = `
INTERFACE lif_base.
  METHODS real_method.
ENDINTERFACE.

INTERFACE lif_derived.
  INTERFACES lif_base.
  ALIASES real_method FOR lif_base~real_method.
  ALIASES bogus_method FOR lif_base~does_not_exist.
ENDINTERFACE.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.contain("does_not_exist");
  });

  it("error, ALIASES in class for method not existing in the referenced interface", () => {
    const abap = `
INTERFACE lif_base.
  METHODS real_method.
ENDINTERFACE.

CLASS lcl DEFINITION.
  PUBLIC SECTION.
    INTERFACES lif_base.
    ALIASES bogus_method FOR lif_base~does_not_exist.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD lif_base~real_method.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.contain("does_not_exist");
  });

  it("ok, ALIASES for event", () => {
    const abap = `
INTERFACE lif_base.
  EVENTS bar.
ENDINTERFACE.

INTERFACE lif_derived.
  INTERFACES lif_base.
  ALIASES bar FOR lif_base~bar.
ENDINTERFACE.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, ALIASES for method of interface included in the referenced interface", () => {
    const abap = `
INTERFACE lif_toptop.
  METHODS bar.
ENDINTERFACE.

INTERFACE lif_top.
  INTERFACES lif_toptop.
ENDINTERFACE.

INTERFACE lif_sub.
  INTERFACES lif_top.
  ALIASES bar FOR lif_top~bar.
ENDINTERFACE.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, ALIASES for component of voided interface", () => {
    const abap = `
INTERFACE lif_top.
  INTERFACES if_voided.
ENDINTERFACE.

INTERFACE lif_sub.
  INTERFACES lif_top.
  ALIASES bar FOR lif_top~bar.
ENDINTERFACE.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, attribute via ALIASES of implemented interface, issue 3580", () => {
    const abap = `
INTERFACE lif.
  DATA mv_foo TYPE string READ-ONLY.
ENDINTERFACE.

INTERFACE lif2.
  INTERFACES lif.
  ALIASES foo FOR lif~mv_foo.
ENDINTERFACE.

CLASS lcl DEFINITION.
  PUBLIC SECTION.
    INTERFACES lif2.
    METHODS constructor.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD constructor.
    lif2~foo = \`bar\`.
    WRITE lif2~foo.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, constant and type via ALIASES of implemented interface", () => {
    const abap = `
INTERFACE lif.
  CONSTANTS c_foo TYPE i VALUE 2.
  TYPES ty_foo TYPE string.
ENDINTERFACE.

INTERFACE lif2.
  INTERFACES lif.
  ALIASES c_bar FOR lif~c_foo.
  ALIASES ty_bar FOR lif~ty_foo.
ENDINTERFACE.

CLASS lcl DEFINITION.
  PUBLIC SECTION.
    INTERFACES lif2.
    METHODS run.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD run.
    DATA lv_foo TYPE lif2~ty_bar.
    lv_foo = |{ lif2~c_bar }|.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("error, unknown component via implemented interface", () => {
    const abap = `
INTERFACE lif.
  DATA mv_foo TYPE string READ-ONLY.
ENDINTERFACE.

INTERFACE lif2.
  INTERFACES lif.
  ALIASES foo FOR lif~mv_foo.
ENDINTERFACE.

CLASS lcl DEFINITION.
  PUBLIC SECTION.
    INTERFACES lif2.
    METHODS constructor.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD constructor.
    lif2~bar = \`bar\`.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.contain("lif2~bar");
  });

  it("ok, WRITE AT / with options", () => {
    const abap = `WRITE AT / 'sdfsd' AS LINE.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("GET TIME STAMP FIELD, string target is not compatible", () => {
    const abap = `
DATA lv_str TYPE string.
GET TIME STAMP FIELD lv_str.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0]?.getMessage()).to.equal("GET TIME STAMP FIELD, target type not compatible");
  });

  it("ok, CS with dereferenced generic data reference", () => {
    const abap = `
DATA c TYPE c LENGTH 6 VALUE 'ABCDEF'.
DATA r TYPE REF TO data.
GET REFERENCE OF c INTO r.
IF r->* CS 'ABC'.
  WRITE 'OK'.
ENDIF.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, DELETE generic sorted table field symbol", () => {
    const abap = `
FIELD-SYMBOLS <table> TYPE SORTED TABLE.
DELETE <table>.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("error, string function result passed to an integer parameter", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS m IMPORTING iv TYPE i.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD m.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  DATA lv_date TYPE string.
  lv_date = sy-datum.
  lcl=>m( substring( val = lv_date len = 4 ) ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(`The result of a string expression cannot be passed to parameter "IV"`);
  });

  const stringExpressionClass = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS m IMPORTING iv TYPE i.
    CLASS-METHODS s IMPORTING iv TYPE string.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD m.
  ENDMETHOD.
  METHOD s.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  DATA lv TYPE string.`;

  for (const call of [
    "lcl=>m( iv = substring( val = lv len = 4 ) ).",
    "lcl=>m( |1| ).",
    "lcl=>m( lv && lv ).",
    "lcl=>m( EXPORTING iv = to_upper( lv ) )."]) {
    it("error, string expression passed to an integer parameter, " + call, () => {
      const issues = runProgram(stringExpressionClass + "\n  " + call);
      expect(issues[0]?.getMessage()).to.equal(`The result of a string expression cannot be passed to parameter "IV"`);
    });
  }

  for (const call of [
    "lcl=>s( substring( val = lv len = 4 ) ).",
    "lcl=>s( |1| ).",
    "lcl=>m( strlen( lv ) ).",
    "lcl=>m( lines( VALUE string_table( ) ) )."]) {
    it("ok, string expression or function passed to a compatible parameter, " + call, () => {
      const issues = runProgram(stringExpressionClass + "\n  " + call);
      expect(issues[0]?.getMessage()).to.equal(undefined);
    });
  }

});

////////////////////////////////////////////////////////////

describe("syntax.ts, RETURNING with EXPORTING or CHANGING before 7.40 SP02", () => {
  const lcl = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS exp EXPORTING e TYPE i RETURNING VALUE(r) TYPE i.
    CLASS-METHODS chg CHANGING c TYPE i RETURNING VALUE(r) TYPE i.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD exp.
  ENDMETHOD.
  METHOD chg.
  ENDMETHOD.
ENDCLASS.`;

  it("v702, the definitions are reported", () => {
    const issues = runProgram(lcl, [], Release.v702);
    expect(issues.map(i => i.getMessage())).to.deep.equal([
      "RETURNING together with EXPORTING parameters is only possible from 7.40 SP02",
      "RETURNING together with CHANGING parameters is only possible from 7.40 SP02",
    ]);
  });

  it("v702, an interface method", () => {
    const abap = `
INTERFACE lif.
  METHODS m IMPORTING i TYPE i CHANGING c TYPE i RETURNING VALUE(r) TYPE i.
ENDINTERFACE.`;
    const issues = runProgram(abap, [], Release.v702);
    expect(issues.map(i => i.getMessage())).to.deep.equal([
      "RETURNING together with CHANGING parameters is only possible from 7.40 SP02",
    ]);
  });

  it("v702, a global interface in the error namespace is reported", () => {
    const abap = `INTERFACE zif_mixed PUBLIC.
  METHODS m EXPORTING e TYPE i RETURNING VALUE(r) TYPE i.
ENDINTERFACE.`;
    const reg = new Registry().addFile(new MemoryFile("zif_mixed.intf.abap", abap));
    const issues = run(reg, [], Release.v702);
    expect(issues.map(i => i.getMessage())).to.deep.equal([
      "RETURNING together with EXPORTING parameters is only possible from 7.40 SP02",
    ]);
  });

  it("v702, an object outside the error namespace is delivered, not reported", () => {
    const abap = `INTERFACE if_mixed PUBLIC.
  METHODS m EXPORTING e TYPE i RETURNING VALUE(r) TYPE i.
ENDINTERFACE.`;
    const reg = new Registry().addFile(new MemoryFile("if_mixed.intf.abap", abap));
    const issues = run(reg, [], Release.v702);
    expect(issues.map(i => i.getMessage())).to.deep.equal([]);
  });

  it("v702, IMPORTING and RETURNING is fine", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS m IMPORTING i TYPE i RETURNING VALUE(r) TYPE i.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD m.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  DATA lv TYPE i.
  lv = lcl=>m( 1 ).
  lv = lcl=>m( EXPORTING i = 1 ).
  IF lcl=>m( i = 1 ) = 2.
  ENDIF.`;
    const issues = runProgram(abap, [], Release.v702);
    expect(issues.map(i => i.getMessage())).to.deep.equal([]);
  });

  it("v702, the functional calls with IMPORTING and CHANGING are reported", () => {
    const abap = lcl + `

START-OF-SELECTION.
  DATA lo TYPE REF TO lcl.
  DATA lv TYPE i.
  DATA lv_y TYPE i.
  CREATE OBJECT lo.
  lv = lo->exp( IMPORTING e = lv_y ).
  lv = lcl=>chg( CHANGING c = lv_y ).
  IF lo->exp( IMPORTING e = lv_y ) = 2.
  ENDIF.`;
    const issues = runProgram(abap, [], Release.v702);
    expect(issues.map(i => i.getMessage())).to.deep.equal([
      "RETURNING together with EXPORTING parameters is only possible from 7.40 SP02",
      "RETURNING together with CHANGING parameters is only possible from 7.40 SP02",
      "A functional method call cannot pass IMPORTING parameters before 7.40 SP02",
      "A functional method call cannot pass CHANGING parameters before 7.40 SP02",
      "A functional method call cannot pass IMPORTING parameters before 7.40 SP02",
    ]);
  });

  it("v702, a standalone call with IMPORTING is fine", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS m EXPORTING e TYPE i.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD m.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  DATA lv TYPE i.
  lcl=>m( IMPORTING e = lv ).`;
    const issues = runProgram(abap, [], Release.v702);
    expect(issues.map(i => i.getMessage())).to.deep.equal([]);
  });

  it("v750, definitions and functional calls are fine", () => {
    const abap = lcl + `

START-OF-SELECTION.
  DATA lo TYPE REF TO lcl.
  DATA lv TYPE i.
  DATA lv_y TYPE i.
  CREATE OBJECT lo.
  lv = lo->exp( IMPORTING e = lv_y ).
  lv = lcl=>chg( CHANGING c = lv_y ).`;
    const issues = runProgram(abap, [], Release.v750);
    expect(issues.map(i => i.getMessage())).to.deep.equal([]);
  });
});

describe("syntax.ts, PERFORM parameters, STRUCTURE typing", () => {

  function tabl(name: string, fields: string[]): string {
    return `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_TABL" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD02V>
    <TABNAME>${name}</TABNAME>
    <DDLANGUAGE>E</DDLANGUAGE>
    <TABCLASS>INTTAB</TABCLASS>
   </DD02V>
   <DD03P_TABLE>
${fields.join("\n")}
   </DD03P_TABLE>
  </asx:values>
 </asx:abap>
</abapGit>`;
  }

  function char(name: string, leng: string): string {
    return `    <DD03P>
     <FIELDNAME>${name}</FIELDNAME>
     <DATATYPE>CHAR</DATATYPE>
     <LENG>${leng}</LENG>
    </DD03P>`;
  }

  function include(name: string): string {
    return `    <DD03P>
     <FIELDNAME>.INCLUDE</FIELDNAME>
     <PRECFIELD>${name}</PRECFIELD>
     <COMPTYPE>S</COMPTYPE>
    </DD03P>`;
  }

  const zttyp = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_TTYP" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD40V>
    <TYPENAME>ZTTYP</TYPENAME>
    <DDLANGUAGE>E</DDLANGUAGE>
    <ROWTYPE>ZKEY</ROWTYPE>
    <ROWKIND>S</ROWKIND>
    <ACCESSMODE>T</ACCESSMODE>
    <KEYDEF>D</KEYDEF>
    <KEYKIND>N</KEYKIND>
   </DD40V>
  </asx:values>
 </asx:abap>
</abapGit>`;

  // the formal structure, plus a few actuals with the various interesting shapes
  const fixtures = [
    {filename: "zkey.tabl.xml", contents: tabl("ZKEY", [char("FIELD1", "000010"), char("FIELD2", "000010")])},
    {filename: "zbig.tabl.xml", contents: tabl("ZBIG", [include("ZKEY"), char("EXTRA", "000010")])},
    {filename: "zshort.tabl.xml", contents: tabl("ZSHORT", [char("FIELD1", "000010")])},
    {filename: "zother.tabl.xml", contents: tabl("ZOTHER", [char("FIELD1", "000010"), char("FIELD2", "000020")])},
    {filename: "zpair.tabl.xml", contents: tabl("ZPAIR", [char("A", "000005"), char("B", "000009")])},
    {filename: "zswap.tabl.xml", contents: tabl("ZSWAP", [char("A", "000009"), char("B", "000005")])},
    {filename: "zttyp.ttyp.xml", contents: zttyp},
  ];

  function runFixtures(abap: string, extra?: {filename: string, contents: string}[]): Issue[] {
    return runMulti(fixtures.concat([{filename: "zfoobar.prog.abap", contents: abap}], extra ?? []));
  }

  //////////////////////////////////////////////////////////
  // A. USING / CHANGING + STRUCTURE

  it("A1, actual is the same DDIC structure", () => {
    const abap = `
DATA wa TYPE zkey.
PERFORM foo USING wa.
FORM foo USING p STRUCTURE zkey.
ENDFORM.`;
    const issues = runFixtures(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("A2, actual includes the formal structure plus extra fields", () => {
    const abap = `
DATA wa TYPE zbig.
PERFORM foo USING wa.
FORM foo USING p STRUCTURE zkey.
ENDFORM.`;
    const issues = runFixtures(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("A4, prefix component length differs, both purely character-like, fragment view matches", () => {
    // zother is c10 c20, zkey is c10 c10: one character-like fragment each, the formal one is the shorter
    const abap = `
DATA wa TYPE zother.
PERFORM foo USING wa.
FORM foo USING p STRUCTURE zkey.
ENDFORM.`;
    const issues = runFixtures(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("A5, actual shorter than formal", () => {
    const abap = `
DATA wa TYPE zshort.
PERFORM foo USING wa.
FORM foo USING p STRUCTURE zkey.
ENDFORM.`;
    const issues = runFixtures(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.equal("PERFORM parameter type not compatible, p");
  });

  it("A6, actual is elementary", () => {
    const abap = `
DATA wa TYPE i.
PERFORM foo USING wa.
FORM foo USING p STRUCTURE zkey.
ENDFORM.`;
    const issues = runFixtures(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.equal("PERFORM parameter type not compatible, p");
  });

  it("A6b, actual is character-like and long enough, formal purely character-like", () => {
    const abap = `
DATA wa TYPE c LENGTH 20.
PERFORM foo USING wa.
FORM foo USING p STRUCTURE zkey.
ENDFORM.`;
    const issues = runFixtures(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("A6c, actual is character-like but shorter than the formal", () => {
    const abap = `
DATA wa TYPE c LENGTH 15.
PERFORM foo USING wa.
FORM foo USING p STRUCTURE zkey.
ENDFORM.`;
    const issues = runFixtures(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.equal("PERFORM parameter type not compatible, p");
  });

  it("A7, actual is an internal table", () => {
    const abap = `
DATA wa TYPE STANDARD TABLE OF zkey WITH EMPTY KEY.
PERFORM foo USING wa.
FORM foo USING p STRUCTURE zkey.
ENDFORM.`;
    const issues = runFixtures(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.equal("PERFORM parameter type not compatible, p");
  });

  it("A8, actual is an object reference", () => {
    const abap = `
DATA wa TYPE REF TO object.
PERFORM foo USING wa.
FORM foo USING p STRUCTURE zkey.
ENDFORM.`;
    const issues = runFixtures(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.equal("PERFORM parameter type not compatible, p");
  });

  it("A9, VALUE() pass-by-value variant", () => {
    const abap = `
DATA wa TYPE zbig.
PERFORM foo USING wa.
FORM foo USING VALUE(p) STRUCTURE zkey.
ENDFORM.`;
    const issues = runFixtures(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("A10, CHANGING instead of USING", () => {
    const abap = `
DATA wa TYPE zbig.
PERFORM foo CHANGING wa.
FORM foo CHANGING p STRUCTURE zkey.
ENDFORM.`;
    const issues = runFixtures(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("A11, merged USING + CHANGING positional list", () => {
    const abap = `
DATA wa TYPE zbig.
PERFORM foo USING wa CHANGING wa.
FORM foo USING p1 STRUCTURE zkey CHANGING p2 STRUCTURE zkey.
ENDFORM.`;
    const issues = runFixtures(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("A12, formal STRUCTURE of a voided DDIC name", () => {
    const abap = `
DATA wa TYPE zbig.
PERFORM foo USING wa.
FORM foo USING p STRUCTURE mara.
ENDFORM.`;
    const issues = runFixtures(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("A13, actual is a generic field symbol", () => {
    const abap = `
FIELD-SYMBOLS <fs> TYPE any.
PERFORM foo USING <fs>.
FORM foo USING p STRUCTURE zkey.
ENDFORM.`;
    const issues = runFixtures(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("A14, nested, formal has a substructure, actual has it plus extra", () => {
    const abap = `
TYPES: BEGIN OF sub,
         a TYPE c LENGTH 3,
       END OF sub.
TYPES: BEGIN OF small,
         s TYPE sub,
       END OF small.
DATA: BEGIN OF big,
        s     TYPE sub,
        extra TYPE i,
      END OF big.
PERFORM foo USING big.
FORM foo USING p STRUCTURE small.
ENDFORM.`;
    const issues = runFixtures(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("A16, DDIC formal is flat, actual nests the same layout", () => {
    // "big" is byte identical to zpair, but grouped differently, the fragment views are the same
    const abap = `
DATA: BEGIN OF big,
        s TYPE zpair,
      END OF big.
PERFORM foo USING big.
FORM foo USING p STRUCTURE zpair.
ENDFORM.`;
    const issues = runFixtures(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  //////////////////////////////////////////////////////////
  // B. TABLES + STRUCTURE

  it("B1, actual is STANDARD TABLE OF ddic WITH DEFAULT KEY", () => {
    const abap = `
DATA gt TYPE STANDARD TABLE OF zkey WITH DEFAULT KEY.
PERFORM foo TABLES gt.
FORM foo TABLES p STRUCTURE zkey.
ENDFORM.`;
    const issues = runFixtures(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("B2, actual is WITH EMPTY KEY", () => {
    const abap = `
DATA gt TYPE STANDARD TABLE OF zkey WITH EMPTY KEY.
PERFORM foo TABLES gt.
FORM foo TABLES p STRUCTURE zkey.
ENDFORM.`;
    const issues = runFixtures(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("B3, actual from SELECT ... INTO TABLE @DATA()", () => {
    const abap = `
FORM bar.
  SELECT * FROM zkey INTO TABLE @DATA(gt).
  PERFORM foo TABLES gt.
ENDFORM.
FORM foo TABLES p STRUCTURE zkey.
ENDFORM.`;
    const issues = runFixtures(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("B4, actual is LIKE ddic OCCURS 0 WITH HEADER LINE", () => {
    const abap = `
DATA gt LIKE zkey OCCURS 0 WITH HEADER LINE.
PERFORM foo TABLES gt.
FORM foo TABLES p STRUCTURE zkey.
ENDFORM.`;
    const issues = runFixtures(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("B5, actual row includes the formal structure plus extra fields", () => {
    const abap = `
DATA: BEGIN OF gt OCCURS 0.
        INCLUDE STRUCTURE zkey.
DATA:   extra TYPE i,
      END OF gt.
PERFORM foo TABLES gt.
FORM foo TABLES p STRUCTURE zkey.
ENDFORM.`;
    const issues = runFixtures(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("B6, actual is a SORTED TABLE, known gap", () => {
    // real ABAP requires a standard table for a TABLES parameter
    const abap = `
DATA gt TYPE SORTED TABLE OF zkey WITH NON-UNIQUE KEY field1.
PERFORM foo TABLES gt.
FORM foo TABLES p STRUCTURE zkey.
ENDFORM.`;
    const issues = runFixtures(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("B7, actual row shorter than formal", () => {
    const abap = `
DATA gt TYPE STANDARD TABLE OF zshort WITH EMPTY KEY.
PERFORM foo TABLES gt.
FORM foo TABLES p STRUCTURE zkey.
ENDFORM.`;
    const issues = runFixtures(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.equal("PERFORM parameter type not compatible, p");
  });

  it("B8, actual row component length differs, fragment view matches", () => {
    const abap = `
DATA gt TYPE STANDARD TABLE OF zother WITH EMPTY KEY.
PERFORM foo TABLES gt.
FORM foo TABLES p STRUCTURE zkey.
ENDFORM.`;
    const issues = runFixtures(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("B9, actual is a flat structure, not a table", () => {
    const abap = `
DATA wa TYPE zkey.
PERFORM foo TABLES wa.
FORM foo TABLES p STRUCTURE zkey.
ENDFORM.`;
    const issues = runFixtures(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.equal("PERFORM parameter type not compatible, p");
  });

  it("B10, TABLES formal STRUCTURE of a voided DDIC name", () => {
    const abap = `
DATA gt TYPE STANDARD TABLE OF zkey WITH EMPTY KEY.
PERFORM foo TABLES gt.
FORM foo TABLES p STRUCTURE mara.
ENDFORM.`;
    const issues = runFixtures(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("B11, TABLES and USING STRUCTURE params in one FORM", () => {
    const abap = `
DATA wa TYPE zbig.
DATA: BEGIN OF gt OCCURS 0.
        INCLUDE STRUCTURE zkey.
DATA:   extra TYPE i,
      END OF gt.
PERFORM foo TABLES gt USING wa.
FORM foo TABLES p1 STRUCTURE zkey USING p2 STRUCTURE zkey.
ENDFORM.`;
    const issues = runFixtures(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("B12, TABLES formal STRUCTURE of a local data object, actual has character-like rows", () => {
    const abap = `
DATA: BEGIN OF zvbeln,
        field1 TYPE c LENGTH 10,
      END OF zvbeln.

DATA vbeln_in LIKE zvbeln-field1 OCCURS 0 WITH HEADER LINE.

FORM foo TABLES t_vbeln STRUCTURE zvbeln.
ENDFORM.

START-OF-SELECTION.
  PERFORM foo TABLES vbeln_in.`;
    const issues = runFixtures(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("B13, DELETE body of TABLES formal STRUCTURE of a local data object", () => {
    const abap = `
DATA: BEGIN OF wakp,
        foo TYPE c LENGTH 10,
      END OF wakp.
FORM get_wakh TABLES pt_wakp STRUCTURE wakp.
  DELETE pt_wakp[].
ENDFORM.`;
    const issues = runFixtures(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("B14, TABLES formal STRUCTURE of a local table with header line", () => {
    const abap = `
DATA: BEGIN OF gt_orders OCCURS 0,
        id  TYPE i,
        qty TYPE i,
      END OF gt_orders.

START-OF-SELECTION.
  gt_orders-id = 1.
  gt_orders-qty = 5.
  APPEND gt_orders.
  gt_orders-id = 2.
  gt_orders-qty = 7.
  APPEND gt_orders.
  PERFORM show TABLES gt_orders.

FORM show TABLES pt_orders STRUCTURE gt_orders.
  LOOP AT pt_orders.
    WRITE: / pt_orders-id, pt_orders-qty.
  ENDLOOP.
ENDFORM.`;
    const issues = runFixtures(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  //////////////////////////////////////////////////////////
  // C. non-STRUCTURE typing must not loosen

  it("C1, USING p TYPE ddic, actual longer", () => {
    const abap = `
DATA wa TYPE zbig.
PERFORM foo USING wa.
FORM foo USING p TYPE zkey.
ENDFORM.`;
    const issues = runFixtures(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.equal("PERFORM parameter type not compatible, p");
  });

  it("C2, USING p LIKE ddic, actual longer", () => {
    const abap = `
DATA wa TYPE zbig.
PERFORM foo USING wa.
FORM foo USING p LIKE zkey.
ENDFORM.`;
    const issues = runFixtures(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.equal("PERFORM parameter type not compatible, p");
  });

  it("C4, untyped USING, actual longer", () => {
    const abap = `
DATA wa TYPE zbig.
PERFORM foo USING wa.
FORM foo USING p.
ENDFORM.`;
    const issues = runFixtures(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("C5, untyped TABLES", () => {
    const abap = `
DATA gt TYPE STANDARD TABLE OF zkey WITH EMPTY KEY.
PERFORM foo TABLES gt.
FORM foo TABLES p.
ENDFORM.`;
    const issues = runFixtures(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  //////////////////////////////////////////////////////////
  // D. plumbing

  it("D1, wrong number of parameters", () => {
    const abap = `
DATA wa TYPE zbig.
PERFORM foo USING wa wa.
FORM foo USING p STRUCTURE zkey.
ENDFORM.`;
    const issues = runFixtures(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.equal("PERFORM, expected 1 USING/CHANGING parameters, found 2");
  });

  it("D2, two bad STRUCTURE params, only the first is reported", () => {
    const abap = `
DATA wa TYPE zshort.
PERFORM foo USING wa wa.
FORM foo USING p1 STRUCTURE zkey p2 STRUCTURE zkey.
ENDFORM.`;
    const issues = runFixtures(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.equal("PERFORM parameter type not compatible, p1");
  });

  it("D3, PERFORM ... IN PROGRAM is skipped", () => {
    const abap = `
DATA wa TYPE i.
PERFORM foo IN PROGRAM zother_prog USING wa.`;
    const issues = runFixtures(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("D4, dynamic PERFORM is skipped", () => {
    const abap = `
DATA wa TYPE i.
DATA name TYPE string.
PERFORM (name) IN PROGRAM zother_prog USING wa.`;
    const issues = runFixtures(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  //////////////////////////////////////////////////////////
  // E. cross cutting

  it("E1, actual is the header line of a LIKE ddic OCCURS table", () => {
    const abap = `
DATA gt LIKE zbig OCCURS 0 WITH HEADER LINE.
PERFORM foo USING gt.
FORM foo USING p STRUCTURE zkey.
ENDFORM.`;
    const issues = runFixtures(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("E2, TABLES actual passed as an explicit table body", () => {
    const abap = `
DATA: BEGIN OF gt OCCURS 0.
        INCLUDE STRUCTURE zkey.
DATA:   extra TYPE i,
      END OF gt.
PERFORM foo TABLES gt[].
FORM foo TABLES p STRUCTURE zkey.
ENDFORM.`;
    const issues = runFixtures(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("E3, per parameter dispatch, STRUCTURE relaxed but TYPE still strict", () => {
    const abap = `
DATA wa TYPE zbig.
PERFORM foo USING wa wa.
FORM foo USING p1 STRUCTURE zkey p2 TYPE zkey.
ENDFORM.`;
    const issues = runFixtures(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.equal("PERFORM parameter type not compatible, p2");
  });

  it("E4, reordered components with differing lengths, same character-like fragment", () => {
    // c9 c5 and c5 c9 are both a single character-like fragment of length 14
    const abap = `
DATA wa TYPE zswap.
PERFORM foo USING wa.
FORM foo USING p STRUCTURE zpair.
ENDFORM.`;
    const issues = runFixtures(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("E5, FORM in an INCLUDE, PERFORM in the main program", () => {
    const abap = `
DATA wa TYPE zbig.
INCLUDE zincl.
PERFORM foo USING wa.`;
    const zincl = `
FORM foo USING p STRUCTURE zkey.
ENDFORM.`;
    const issues = runFixtures(abap, [
      {filename: "zincl.prog.abap", contents: zincl},
      {filename: "zincl.prog.xml", contents: "<SUBC>I</SUBC>"}]);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("E6, formal typed via a DDIC table type, actual EMPTY KEY", () => {
    const abap = `
DATA gt TYPE STANDARD TABLE OF zkey WITH EMPTY KEY.
PERFORM foo USING gt.
FORM foo USING p TYPE zttyp.
ENDFORM.`;
    const issues = runFixtures(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.equal("PERFORM parameter type not compatible, p");
  });

  //////////////////////////////////////////////////////////
  // known gaps, not addressed by the STRUCTURE relaxation

  it.skip("gap, FORM parameters typed against program-local names are never checked", () => {
    // FormDefinition is built with CurrentScope.buildDefault(), so "STRUCTURE small"
    // resolves to Void/Unknown instead of the program-local TYPES, see A17
    const abap = `
TYPES: BEGIN OF small,
         f1 TYPE c LENGTH 10,
       END OF small.
DATA wa TYPE i.
PERFORM foo USING wa.
FORM foo USING p STRUCTURE small.
ENDFORM.`;
    const issues = runFixtures(abap);
    expect(issues.length).to.equal(1);
  });

  it.skip("gap, TABLES accepts sorted and hashed tables", () => {
    // real ABAP requires a standard table for a TABLES parameter, abaplint accepts any
    // table because keyType "user" bypasses the key comparison, see B6
    const abap = `
DATA gt TYPE SORTED TABLE OF zkey WITH NON-UNIQUE KEY field1.
PERFORM foo TABLES gt.
FORM foo TABLES p STRUCTURE zkey.
ENDFORM.`;
    const issues = runFixtures(abap);
    expect(issues.length).to.equal(1);
  });

});

describe("syntax.ts, REF # into a generic target", () => {
  const message = "REF #( ) cannot infer a type from a generic target";

  it("error, field symbol TYPE any", () => {
    const abap = `
DATA lr_data TYPE REF TO data.
DATA lv_source TYPE i.
FIELD-SYMBOLS <val> TYPE any.
ASSIGN lr_data->* TO <val>.
<val> = REF #( lv_source ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.contain(message);
  });

  it("error, field symbol TYPE data", () => {
    const abap = `
DATA lv_source TYPE i.
FIELD-SYMBOLS <val> TYPE data.
<val> = REF #( lv_source ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.contain(message);
  });

  it("error, field symbol TYPE any, Cloud", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS run.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD run.
    DATA lv_source TYPE i.
    FIELD-SYMBOLS <val> TYPE any.
    <val> = REF #( lv_source ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap, [], undefined, undefined, LanguageVersion.Cloud);
    expect(issues[0]?.getMessage()).to.contain(message);
  });

  it("ok, target TYPE REF TO data", () => {
    const abap = `
DATA lv_source TYPE i.
DATA lr TYPE REF TO data.
lr = REF #( lv_source ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, target TYPE REF TO typed", () => {
    const abap = `
TYPES ty TYPE i.
DATA lv_source TYPE ty.
DATA lr TYPE REF TO ty.
lr = REF #( lv_source ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, method parameter", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS run IMPORTING ir TYPE REF TO data.
    CLASS-METHODS run_any IMPORTING ia TYPE any.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD run.
  ENDMETHOD.
  METHOD run_any.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  DATA lv_source TYPE i.
  lcl=>run( REF #( lv_source ) ).
  lcl=>run( ir = REF #( lv_source ) ).
  lcl=>run_any( REF #( lv_source ) ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, inside VALUE #( ) and NEW #( )", () => {
    const abap = `
TYPES: BEGIN OF ty_s,
         ref TYPE REF TO data,
       END OF ty_s.
DATA lv_source TYPE i.
DATA ls TYPE ty_s.
DATA lr_s TYPE REF TO ty_s.
FIELD-SYMBOLS <val> TYPE any.
ASSIGN ls TO <val>.
ls = VALUE #( ref = REF #( lv_source ) ).
lr_s = NEW #( ref = REF #( lv_source ) ).
<val> = VALUE ty_s( ref = REF #( lv_source ) ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, explicit type REF data( ) and REF ty( )", () => {
    const abap = `
TYPES ty TYPE i.
DATA lr_data TYPE REF TO data.
DATA lv_source TYPE ty.
FIELD-SYMBOLS <val> TYPE any.
ASSIGN lr_data->* TO <val>.
<val> = REF data( lv_source ).
<val> = REF ty( lv_source ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, field symbol TYPE REF TO data", () => {
    const abap = `
DATA lv_source TYPE i.
FIELD-SYMBOLS <ref> TYPE REF TO data.
<ref> = REF #( lv_source ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, inline declaration", () => {
    const abap = `
DATA lv_source TYPE i.
DATA(lr) = REF #( lv_source ).
FINAL(lr2) = REF #( lv_source ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, returning parameter TYPE REF TO data", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS run IMPORTING iv TYPE i RETURNING VALUE(rv) TYPE REF TO data.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD run.
    rv = REF #( iv ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, REF # nested in a source, target field symbol TYPE any", () => {
    const abap = `
DATA lv_source TYPE i.
DATA lr_data TYPE REF TO data.
FIELD-SYMBOLS <val> TYPE any.
ASSIGN lr_data TO <val>.
<val> = CAST data( REF #( lv_source ) ).
<val> = COND #( WHEN 1 = 1 THEN REF data( lv_source ) ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, inline declaration from a generic CHANGING parameter TYPE ANY TABLE", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS foo
      CHANGING data_table TYPE ANY TABLE.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD foo.
    DATA(lt_data) = REF #( data_table ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(0, issues.map(i => i.getMessage()).join(", "));
  });
});

describe("syntax.ts, DATA LIKE REF TO a generic table", () => {
  const message = "DATA definition cannot be generic";
  const method = (body: string) => `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS run IMPORTING it TYPE STANDARD TABLE it_typed TYPE string_table.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD run.
${body}
  ENDMETHOD.
ENDCLASS.`;

  it("error, field symbol TYPE STANDARD TABLE", () => {
    const issues = runProgram(method(`
    FIELD-SYMBOLS <tab> TYPE STANDARD TABLE.
    ASSIGN it TO <tab>.
    DATA lr LIKE REF TO <tab>.`));
    expect(issues[0]?.getMessage()).to.contain(message);
  });

  it("error, field symbol TYPE ANY TABLE", () => {
    const issues = runProgram(method(`
    FIELD-SYMBOLS <tab> TYPE ANY TABLE.
    ASSIGN it TO <tab>.
    DATA lr LIKE REF TO <tab>.`));
    expect(issues[0]?.getMessage()).to.contain(message);
  });

  it("error, generic table parameter", () => {
    const issues = runProgram(method(`
    DATA lr LIKE REF TO it.`));
    expect(issues[0]?.getMessage()).to.contain(message);
  });

  it("ok, fully typed table parameter", () => {
    const issues = runProgram(method(`
    DATA lr LIKE REF TO it_typed.`));
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, field symbol typed with a table type", () => {
    const issues = runProgram(method(`
    FIELD-SYMBOLS <tab> TYPE string_table.
    ASSIGN it_typed TO <tab>.
    DATA lr LIKE REF TO <tab>.`));
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, TYPE REF TO data", () => {
    const issues = runProgram(method(`
    DATA lr TYPE REF TO data.
    GET REFERENCE OF it INTO lr.`));
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });
});

describe("syntax.ts, LIKE REF TO a generic data object, #3231", () => {
  const message = "LIKE REF TO not possible";
  const method = (body: string) => `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS run IMPORTING val TYPE data simp TYPE simple str TYPE string.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD run.
${body}
  ENDMETHOD.
ENDCLASS.`;

  it("error, parameter TYPE data", () => {
    const issues = runProgram(method(`
    DATA lr LIKE REF TO val.`));
    expect(issues[0]?.getMessage()).to.contain(message);
  });

  it("error, parameter TYPE simple", () => {
    const issues = runProgram(method(`
    DATA lr LIKE REF TO simp.`));
    expect(issues[0]?.getMessage()).to.contain(message);
  });

  it("error, field symbol TYPE data", () => {
    const issues = runProgram(method(`
    FIELD-SYMBOLS <fs> TYPE data.
    ASSIGN str TO <fs>.
    DATA lr LIKE REF TO <fs>.`));
    expect(issues[0]?.getMessage()).to.contain(message);
  });

  it("ok, fully typed parameter", () => {
    const issues = runProgram(method(`
    DATA lr LIKE REF TO str.`));
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, TYPE REF TO data", () => {
    const issues = runProgram(method(`
    DATA lr TYPE REF TO data.
    GET REFERENCE OF val INTO lr.`));
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });
});

describe("syntax.ts, generic data reference dereferenced as a target", () => {
  const message = "A generic reference cannot be dereferenced";
  const method = (body: string) => `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS run IMPORTING ir TYPE REF TO data ir_typed TYPE REF TO i.
    METHODS give EXPORTING ev TYPE any.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD give.
  ENDMETHOD.
  METHOD run.
${body}
  ENDMETHOD.
ENDCLASS.`;

  it("error below v756, CLEAR", () => {
    const issues = runProgram(method(`    CLEAR ir->*.`), [], Release.v750);
    expect(issues[0]?.getMessage()).to.contain(message);
  });

  it("error below v756, IMPORTING target", () => {
    const issues = runProgram(method(`    give( IMPORTING ev = ir->* ).`), [], Release.v750);
    expect(issues[0]?.getMessage()).to.contain(message);
  });

  it("error below v756, assignment target", () => {
    const issues = runProgram(method(`    ir->* = 5.`), [], Release.v750);
    expect(issues[0]?.getMessage()).to.contain(message);
  });

  it("ok from v756 on, CLEAR", () => {
    const issues = runProgram(method(`    CLEAR ir->*.`), [], Release.v756);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok in Cloud, IMPORTING target", () => {
    const issues = runProgram(method(`    give( IMPORTING ev = ir->* ).`), [], Release.Newest, undefined, LanguageVersion.Cloud);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok below v756, ASSIGN of the generic reference", () => {
    const issues = runProgram(method(`    FIELD-SYMBOLS <val> TYPE any.
    ASSIGN ir->* TO <val>.
    CLEAR <val>.`), [], Release.v750);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok below v756, typed reference", () => {
    const issues = runProgram(method(`    CLEAR ir_typed->*.
    ir_typed->* = 5.`), [], Release.v750);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });
});

describe("syntax.ts, dynamic component selector on a generic operand", () => {
  const method = (body: string) => `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS run IMPORTING val TYPE any io TYPE REF TO object ir TYPE REF TO data.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD run.
    DATA lv_name TYPE string.
    FIELD-SYMBOLS <comp> TYPE any.
${body}
  ENDMETHOD.
ENDCLASS.`;

  it("error below v756, TYPE any parameter", () => {
    const issues = runProgram(method(`    ASSIGN val->(lv_name) TO <comp>.`), [], Release.v752);
    expect(issues[0]?.getMessage()).to.equal(`"val" is not a reference variable`);
  });

  it("error below v756, TYPE any field symbol", () => {
    const issues = runProgram(method(`    FIELD-SYMBOLS <val> TYPE any.
    ASSIGN val TO <val>.
    ASSIGN <val>->(lv_name) TO <comp>.`), [], Release.v702);
    expect(issues[0]?.getMessage()).to.equal(`"<val>" is not a reference variable`);
  });

  it("ok from v756 on", () => {
    const issues = runProgram(method(`    ASSIGN val->(lv_name) TO <comp>.`), [], Release.v756);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok in Cloud", () => {
    const issues = runProgram(method(`    ASSIGN val->(lv_name) TO <comp>.`), [], Release.Newest, undefined, LanguageVersion.Cloud);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok below v756, REF TO object and REF TO data", () => {
    const issues = runProgram(method(`    ASSIGN io->(lv_name) TO <comp>.
    ASSIGN ir->(lv_name) TO <comp>.`), [], Release.v702);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok below v756, ASSIGN COMPONENT of a generic operand", () => {
    const issues = runProgram(method(`    ASSIGN COMPONENT lv_name OF STRUCTURE val TO <comp>.`), [], Release.v702);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });
});

describe("syntax.ts, CORRESPONDING # with a generic target", () => {
  const message = "CORRESPONDING #, the type of the target is generic";
  const method = (body: string) => `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    TYPES: BEGIN OF ty_s,
             a TYPE i,
             b TYPE string,
           END OF ty_s.
    METHODS run IMPORTING is_row TYPE ty_s CHANGING cs_any TYPE any.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD run.
    DATA ls_row TYPE ty_s.
    FIELD-SYMBOLS <row_out> TYPE any.
    FIELD-SYMBOLS <row_in> TYPE any.
    ASSIGN cs_any TO <row_out>.
    ASSIGN cs_any TO <row_in>.
${body}
  ENDMETHOD.
ENDCLASS.`;

  it("error below v756, generic field symbol as the target", () => {
    const issues = runProgram(method(`    <row_out> = CORRESPONDING #( is_row ).`), [], Release.v750);
    expect(issues[0]?.getMessage()).to.equal(message);
  });

  it("error below v756, generic target and generic source", () => {
    const issues = runProgram(method(`    <row_out> = CORRESPONDING #( <row_in> ).`), [], Release.v750);
    expect(issues[0]?.getMessage()).to.equal(message);
  });

  it("ok from v756 on", () => {
    const issues = runProgram(method(`    <row_out> = CORRESPONDING #( is_row ).`), [], Release.v756);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok in Cloud", () => {
    const issues = runProgram(method(`    <row_out> = CORRESPONDING #( is_row ).`), [], Release.Newest, undefined, LanguageVersion.Cloud);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok below v756, typed target", () => {
    const issues = runProgram(method(`    ls_row = CORRESPONDING #( is_row ).`), [], Release.v750);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok below v756, target typed with data", () => {
    const issues = runProgram(method(`    FIELD-SYMBOLS <row_data> TYPE data.
    ASSIGN cs_any TO <row_data>.
    <row_data> = CORRESPONDING #( is_row ).`), [], Release.v750);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok below v756, MOVE-CORRESPONDING into the generic target", () => {
    const issues = runProgram(method(`    CLEAR <row_out>.
    MOVE-CORRESPONDING is_row TO <row_out>.`), [], Release.v750);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });
});

describe("syntax.ts, TYPES visibility", () => {
  const zcl = `CLASS zcl_types DEFINITION PUBLIC CREATE PUBLIC.
  PUBLIC SECTION.
    TYPES ty_public TYPE i.
    METHODS run.
  PROTECTED SECTION.
    TYPES ty_protected TYPE i.
  PRIVATE SECTION.
    TYPES ty_private TYPE STANDARD TABLE OF i WITH EMPTY KEY.
ENDCLASS.
CLASS zcl_types IMPLEMENTATION.
  METHOD run.
    DATA lt_rows TYPE zcl_types=>ty_private.
    DATA lv_value TYPE zcl_types=>ty_protected.
    CLEAR: lt_rows, lv_value.
  ENDMETHOD.
ENDCLASS.`;

  function check(objects: {filename: string, contents: string}[]): string[] {
    return runMulti([{filename: "zcl_types.clas.abap", contents: zcl}, ...objects]).map(i => i.getMessage());
  }

  it("a private and a protected type used from another class", () => {
    const abap = `CLASS zcl_user DEFINITION PUBLIC CREATE PUBLIC.
  PUBLIC SECTION.
    METHODS run.
ENDCLASS.
CLASS zcl_user IMPLEMENTATION.
  METHOD run.
    DATA lt_rows TYPE zcl_types=>ty_private.
    DATA lv_value TYPE zcl_types=>ty_protected.
    CLEAR: lt_rows, lv_value.
  ENDMETHOD.
ENDCLASS.`;
    expect(check([{filename: "zcl_user.clas.abap", contents: abap}])).to.deep.equal([
      "Access to private type \"TY_PRIVATE\" is not allowed",
      "Access to protected type \"TY_PROTECTED\" is not allowed",
    ]);
  });

  it("a protected type used from another class", () => {
    const abap = `CLASS zcl_user DEFINITION PUBLIC CREATE PUBLIC.
  PUBLIC SECTION.
    METHODS run.
ENDCLASS.
CLASS zcl_user IMPLEMENTATION.
  METHOD run.
    DATA lv_value TYPE zcl_types=>ty_protected.
    CLEAR lv_value.
  ENDMETHOD.
ENDCLASS.`;
    expect(check([{filename: "zcl_user.clas.abap", contents: abap}])).to.deep.equal([
      "Access to protected type \"TY_PROTECTED\" is not allowed",
    ]);
  });

  it("a private type in the signature of another class", () => {
    const abap = `CLASS zcl_user DEFINITION PUBLIC CREATE PUBLIC.
  PUBLIC SECTION.
    METHODS run RETURNING VALUE(result) TYPE zcl_types=>ty_private.
ENDCLASS.
CLASS zcl_user IMPLEMENTATION.
  METHOD run.
  ENDMETHOD.
ENDCLASS.`;
    expect(check([{filename: "zcl_user.clas.abap", contents: abap}])).to.deep.equal([
      "Access to private type \"TY_PRIVATE\" is not allowed",
    ]);
  });

  it("the class itself, a public type, and a protected type in a subclass are fine", () => {
    const abap = `CLASS zcl_sub DEFINITION PUBLIC INHERITING FROM zcl_types CREATE PUBLIC.
  PUBLIC SECTION.
    METHODS sub.
ENDCLASS.
CLASS zcl_sub IMPLEMENTATION.
  METHOD sub.
    DATA lv_value TYPE zcl_types=>ty_protected.
    DATA lv_public TYPE zcl_types=>ty_public.
    CLEAR: lv_value, lv_public.
  ENDMETHOD.
ENDCLASS.`;
    expect(check([{filename: "zcl_sub.clas.abap", contents: abap}])).to.deep.equal([]);
  });

  it("a friend may use the private type", () => {
    const friend = zcl.replace("CREATE PUBLIC.", "CREATE PUBLIC GLOBAL FRIENDS zcl_friend.");
    const abap = `CLASS zcl_friend DEFINITION PUBLIC CREATE PUBLIC.
  PUBLIC SECTION.
    METHODS run.
ENDCLASS.
CLASS zcl_friend IMPLEMENTATION.
  METHOD run.
    DATA lt_rows TYPE zcl_types=>ty_private.
    CLEAR lt_rows.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runMulti([
      {filename: "zcl_types.clas.abap", contents: friend},
      {filename: "zcl_friend.clas.abap", contents: abap}]);
    expect(issues.map(i => i.getMessage())).to.deep.equal([]);
  });

  it("a local test class with LOCAL FRIENDS may use the private type", () => {
    const tests = `CLASS ltcl_test DEFINITION DEFERRED.
CLASS zcl_types DEFINITION LOCAL FRIENDS ltcl_test.
CLASS ltcl_test DEFINITION FOR TESTING DURATION SHORT RISK LEVEL HARMLESS.
  PRIVATE SECTION.
    METHODS rows RETURNING VALUE(result) TYPE zcl_types=>ty_private.
ENDCLASS.
CLASS ltcl_test IMPLEMENTATION.
  METHOD rows.
  ENDMETHOD.
ENDCLASS.`;
    expect(check([{filename: "zcl_types.clas.testclasses.abap", contents: tests}])).to.deep.equal([]);
  });

  it("a local test class without friendship may not", () => {
    const tests = `CLASS ltcl_test DEFINITION FOR TESTING DURATION SHORT RISK LEVEL HARMLESS.
  PRIVATE SECTION.
    METHODS rows RETURNING VALUE(result) TYPE zcl_types=>ty_private.
ENDCLASS.
CLASS ltcl_test IMPLEMENTATION.
  METHOD rows.
  ENDMETHOD.
ENDCLASS.`;
    expect(check([{filename: "zcl_types.clas.testclasses.abap", contents: tests}])).to.deep.equal([
      "Access to private type \"TY_PRIVATE\" is not allowed",
    ]);
  });

});

describe("syntax.ts, attribute visibility", () => {
  const owner = `
CLASS lcl_owner DEFINITION.
  PUBLIC SECTION.
    DATA mv_pub TYPE i READ-ONLY.
  PROTECTED SECTION.
    DATA mv_prot TYPE i.
    CLASS-DATA gv_prot TYPE i.
  PRIVATE SECTION.
    DATA mv_priv TYPE i.
    CLASS-DATA gv_priv TYPE i.
    CONSTANTS gc_priv TYPE i VALUE 1.
    METHODS own_access IMPORTING io_other TYPE REF TO lcl_owner.
ENDCLASS.

CLASS lcl_owner IMPLEMENTATION.
  METHOD own_access.
    mv_priv = io_other->mv_priv.
  ENDMETHOD.
ENDCLASS.`;

  const user = (body: string) => owner + `

CLASS lcl_user DEFINITION.
  PUBLIC SECTION.
    METHODS run.
ENDCLASS.

CLASS lcl_user IMPLEMENTATION.
  METHOD run.
    DATA lo TYPE REF TO lcl_owner.
    DATA lv TYPE i.
    CREATE OBJECT lo.
${body}
  ENDMETHOD.
ENDCLASS.`;

  it("error, private instance attribute read from another class", () => {
    const issues = runProgram(user(`    lv = lo->mv_priv.`));
    expect(issues[0]?.getMessage()).to.equal(`Attribute "mv_priv" is private and cannot be accessed`);
  });

  it("error, private instance attribute written from another class", () => {
    const issues = runProgram(user(`    lo->mv_priv = 1.`));
    expect(issues[0]?.getMessage()).to.equal(`Attribute "mv_priv" is private and cannot be accessed`);
  });

  it("error, private static attribute", () => {
    const issues = runProgram(user(`    lv = lcl_owner=>gv_priv.`));
    expect(issues[0]?.getMessage()).to.equal(`Attribute "gv_priv" is private and cannot be accessed`);
  });

  it("error, private constant", () => {
    const issues = runProgram(user(`    lv = lcl_owner=>gc_priv.`));
    expect(issues[0]?.getMessage()).to.equal(`Attribute "gc_priv" is private and cannot be accessed`);
  });

  it("error, protected instance attribute from an unrelated class", () => {
    const issues = runProgram(user(`    lv = lo->mv_prot.`));
    expect(issues[0]?.getMessage()).to.equal(`Attribute "mv_prot" is protected and cannot be accessed`);
  });

  it("error, protected static attribute from an unrelated class", () => {
    const issues = runProgram(user(`    lcl_owner=>gv_prot = 1.`));
    expect(issues[0]?.getMessage()).to.equal(`Attribute "gv_prot" is protected and cannot be accessed`);
  });

  it("ok, public read-only attribute", () => {
    const issues = runProgram(user(`    lv = lo->mv_pub.`));
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, private attribute of another instance of the own class", () => {
    const issues = runProgram(owner);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, protected attribute from a subclass", () => {
    const abap = owner + `

CLASS lcl_sub DEFINITION INHERITING FROM lcl_owner.
  PUBLIC SECTION.
    METHODS run.
ENDCLASS.

CLASS lcl_sub IMPLEMENTATION.
  METHOD run.
    mv_prot = 1.
    gv_prot = 2.
    me->mv_prot = 3.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("error, private attribute of the super class from a subclass", () => {
    const abap = owner + `

CLASS lcl_sub DEFINITION INHERITING FROM lcl_owner.
  PUBLIC SECTION.
    METHODS run.
ENDCLASS.

CLASS lcl_sub IMPLEMENTATION.
  METHOD run.
    DATA lv TYPE i.
    lv = me->mv_priv.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(`Attribute "mv_priv" is private and cannot be accessed`);
  });

  it("ok, private attribute from a friend", () => {
    const abap = `
CLASS lcl_user DEFINITION DEFERRED.
CLASS lcl_owner DEFINITION FRIENDS lcl_user.
  PRIVATE SECTION.
    DATA mv_priv TYPE i.
ENDCLASS.

CLASS lcl_owner IMPLEMENTATION.
ENDCLASS.

CLASS lcl_user DEFINITION.
  PUBLIC SECTION.
    METHODS run.
ENDCLASS.

CLASS lcl_user IMPLEMENTATION.
  METHOD run.
    DATA lo TYPE REF TO lcl_owner.
    CREATE OBJECT lo.
    lo->mv_priv = 1.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("friendship of the super class, not via a reference typed with the sub class", () => {
    const abap = `
CLASS lcl_friend DEFINITION DEFERRED.

CLASS lcl_super DEFINITION FRIENDS lcl_friend.
  PROTECTED SECTION.
    DATA mv_value TYPE i.
    METHODS prot_method.
ENDCLASS.

CLASS lcl_super IMPLEMENTATION.
  METHOD prot_method.
  ENDMETHOD.
ENDCLASS.

CLASS lcl_sub DEFINITION INHERITING FROM lcl_super.
ENDCLASS.

CLASS lcl_sub IMPLEMENTATION.
ENDCLASS.

CLASS lcl_friend DEFINITION.
  PUBLIC SECTION.
    METHODS run.
ENDCLASS.

CLASS lcl_friend IMPLEMENTATION.
  METHOD run.
    DATA lo_super TYPE REF TO lcl_super.
    DATA lo_sub TYPE REF TO lcl_sub.

    lo_sub = NEW #( ).
    lo_super = lo_sub.

* static type = class granting friendship: expected OK
    lo_super->mv_value = 1.
    lo_super->prot_method( ).

* static type = subclass, which grants no friendship: expected syntax error
    lo_sub->mv_value = 2.
    lo_sub->prot_method( ).
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  NEW lcl_friend( )->run( ).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(2);
    expect(issues[0].getMessage()).to.equal(`Attribute "mv_value" is protected and cannot be accessed`);
    expect(issues[0].getStart().getRow()).to.equal(39);
    expect(issues[1].getMessage()).to.equal(`Method "prot_method" is protected and cannot be accessed`);
    expect(issues[1].getStart().getRow()).to.equal(40);
  });

  it("ok, interface attribute", () => {
    const abap = `
INTERFACE lif.
  DATA mv TYPE i.
ENDINTERFACE.

CLASS lcl DEFINITION.
  PUBLIC SECTION.
    INTERFACES lif.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
ENDCLASS.

START-OF-SELECTION.
  DATA lo TYPE REF TO lcl.
  CREATE OBJECT lo.
  lo->lif~mv = 1.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("error, global class reads a PRIVATE attribute of another global class", () => {
    const handler = `
CLASS zcl_handler DEFINITION PUBLIC CREATE PUBLIC.
  PUBLIC SECTION.
    METHODS run.
  PRIVATE SECTION.
    CLASS-DATA mv_session_sticky TYPE abap_bool.
ENDCLASS.

CLASS zcl_handler IMPLEMENTATION.
  METHOD run.
  ENDMETHOD.
ENDCLASS.`;
    const action = `
CLASS zcl_action DEFINITION PUBLIC CREATE PUBLIC.
  PUBLIC SECTION.
    METHODS run.
ENDCLASS.

CLASS zcl_action IMPLEMENTATION.
  METHOD run.
    DATA(lv) = zcl_handler=>mv_session_sticky.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runMulti([
      {filename: "zcl_handler.clas.abap", contents: handler},
      {filename: "zcl_action.clas.abap", contents: action}]);
    expect(issues[0]?.getMessage()).to.equal(`Attribute "mv_session_sticky" is private and cannot be accessed`);
  });

  it("ok, local friend test class reads a private attribute", () => {
    const clas = `
CLASS zcl_owner DEFINITION PUBLIC CREATE PUBLIC.
  PRIVATE SECTION.
    DATA mv_priv TYPE i.
ENDCLASS.

CLASS zcl_owner IMPLEMENTATION.
ENDCLASS.`;
    const test = `
CLASS ltcl_test DEFINITION DEFERRED.
CLASS zcl_owner DEFINITION LOCAL FRIENDS ltcl_test.

CLASS ltcl_test DEFINITION FINAL FOR TESTING RISK LEVEL HARMLESS DURATION SHORT.
  PRIVATE SECTION.
    METHODS test01 FOR TESTING.
ENDCLASS.

CLASS ltcl_test IMPLEMENTATION.
  METHOD test01.
    DATA lo TYPE REF TO zcl_owner.
    CREATE OBJECT lo.
    lo->mv_priv = 1.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runMulti([
      {filename: "zcl_owner.clas.abap", contents: clas},
      {filename: "zcl_owner.clas.testclasses.abap", contents: test}]);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("error, test class without LOCAL FRIENDS reads a private attribute", () => {
    const clas = `
CLASS zcl_owner DEFINITION PUBLIC CREATE PUBLIC.
  PRIVATE SECTION.
    DATA mv_priv TYPE i.
ENDCLASS.

CLASS zcl_owner IMPLEMENTATION.
ENDCLASS.`;
    const test = `
CLASS ltcl_test DEFINITION FINAL FOR TESTING RISK LEVEL HARMLESS DURATION SHORT.
  PRIVATE SECTION.
    METHODS test01 FOR TESTING.
ENDCLASS.

CLASS ltcl_test IMPLEMENTATION.
  METHOD test01.
    DATA lo TYPE REF TO zcl_owner.
    CREATE OBJECT lo.
    lo->mv_priv = 1.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runMulti([
      {filename: "zcl_owner.clas.abap", contents: clas},
      {filename: "zcl_owner.clas.testclasses.abap", contents: test}]);
    expect(issues[0]?.getMessage()).to.equal(`Attribute "mv_priv" is private and cannot be accessed`);
  });
});

describe("syntax.ts, member visibility outside a class", () => {
  const clas = `
CLASS zcl_vis DEFINITION PUBLIC CREATE PUBLIC.
  PUBLIC SECTION.
    CLASS-METHODS pub RETURNING VALUE(result) TYPE string.
    CLASS-DATA gv_pub TYPE string.
    DATA mv_pub TYPE string.
  PROTECTED SECTION.
    CLASS-METHODS main RETURNING VALUE(result) TYPE string.
    CLASS-DATA gv_attr TYPE string.
  PRIVATE SECTION.
    CLASS-METHODS priv RETURNING VALUE(result) TYPE string.
    CONSTANTS gc_priv TYPE string VALUE 'x'.
    DATA mv_priv TYPE string.
ENDCLASS.
CLASS zcl_vis IMPLEMENTATION.
  METHOD pub.
    result = priv( ).
  ENDMETHOD.
  METHOD main.
    result = gc_priv.
  ENDMETHOD.
  METHOD priv.
    result = gv_attr.
  ENDMETHOD.
ENDCLASS.`;

  const fugrXml = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_FUGR" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <AREAT>test</AREAT>
   <INCLUDES>
    <SOBJ_NAME>LZVISTOP</SOBJ_NAME>
    <SOBJ_NAME>SAPLZVIS</SOBJ_NAME>
   </INCLUDES>
   <FUNCTIONS>
    <item>
     <FUNCNAME>Z_VIS</FUNCNAME>
     <SHORT_TEXT>test</SHORT_TEXT>
    </item>
   </FUNCTIONS>
  </asx:values>
 </asx:abap>
</abapGit>`;

  const prog = (body: string) => runMulti([
    {filename: "zcl_vis.clas.abap", contents: clas},
    {filename: "zvis_report.prog.abap", contents: `REPORT zvis_report.
DATA lv TYPE string.
DATA lo TYPE REF TO zcl_vis.
${body}`}]).map(i => i.getMessage());

  const fm = (body: string) => runMulti([
    {filename: "zcl_vis.clas.abap", contents: clas},
    {filename: "zvis.fugr.xml", contents: fugrXml},
    {filename: "zvis.fugr.saplzvis.abap", contents: `INCLUDE lzvistop.`},
    {filename: "zvis.fugr.lzvistop.abap", contents: `FUNCTION-POOL zvis.`},
    {filename: "zvis.fugr.z_vis.abap", contents: `FUNCTION z_vis.
  DATA lv TYPE string.
${body}
ENDFUNCTION.`}]).map(i => i.getMessage());

  it("error, protected static method from a report", () => {
    expect(prog(`lv = zcl_vis=>main( ).`)).to.deep.equal([`Method "main" is protected and cannot be accessed`]);
  });

  it("error, private static method from a report", () => {
    expect(prog(`lv = zcl_vis=>priv( ).`)).to.deep.equal([`Method "priv" is private and cannot be accessed`]);
  });

  it("error, protected static attribute from a report", () => {
    expect(prog(`lv = zcl_vis=>gv_attr.`)).to.deep.equal([`Attribute "gv_attr" is protected and cannot be accessed`]);
  });

  it("error, private constant from a report", () => {
    expect(prog(`lv = zcl_vis=>gc_priv.`)).to.deep.equal([`Attribute "gc_priv" is private and cannot be accessed`]);
  });

  it("error, private instance attribute written from a report", () => {
    expect(prog(`CREATE OBJECT lo.
lo->mv_priv = lv.`)).to.deep.equal([`Attribute "mv_priv" is private and cannot be accessed`]);
  });

  it("error, protected static method from a form", () => {
    expect(prog(`PERFORM run.
FORM run.
  lv = zcl_vis=>main( ).
ENDFORM.`)).to.deep.equal([`Method "main" is protected and cannot be accessed`]);
  });

  it("error, protected static method and attribute from a function module", () => {
    expect(fm(`  lv = zcl_vis=>main( ).
  lv = zcl_vis=>gv_attr.`)).to.deep.equal([
      `Method "main" is protected and cannot be accessed`,
      `Attribute "gv_attr" is protected and cannot be accessed`]);
  });

  it("error, private method of a local class from the program", () => {
    const issues = runProgram(`
CLASS lcl DEFINITION.
  PUBLIC SECTION.
  PRIVATE SECTION.
    CLASS-METHODS priv.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD priv.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  lcl=>priv( ).`);
    expect(issues.map(i => i.getMessage())).to.deep.equal([`Method "priv" is private and cannot be accessed`]);
  });

  it("ok, public members from a report, a form and a function module", () => {
    expect(prog(`lv = zcl_vis=>pub( ).
lv = zcl_vis=>gv_pub.
CREATE OBJECT lo.
lv = lo->mv_pub.
PERFORM run.
FORM run.
  lv = zcl_vis=>pub( ).
ENDFORM.`)).to.deep.equal([]);
    expect(fm(`  lv = zcl_vis=>pub( ).
  lv = zcl_vis=>gv_pub.`)).to.deep.equal([]);
  });

  it("ok, protected method from a local subclass in a report", () => {
    expect(prog(`CLASS lcl_sub DEFINITION INHERITING FROM zcl_vis.
  PUBLIC SECTION.
    CLASS-METHODS run RETURNING VALUE(result) TYPE string.
ENDCLASS.
CLASS lcl_sub IMPLEMENTATION.
  METHOD run.
    result = main( ) && zcl_vis=>gv_attr.
  ENDMETHOD.
ENDCLASS.`)).to.deep.equal([]);
  });
});

describe("syntax.ts, SUPER-> calling another method", () => {
  const superClass = `
CLASS lcl_super DEFINITION.
  PUBLIC SECTION.
    INTERFACES lif_intf.
    METHODS constructor.
    METHODS load_data.
    METHODS get_where_clause RETURNING VALUE(rv) TYPE string.
ENDCLASS.

CLASS lcl_super IMPLEMENTATION.
  METHOD constructor.
  ENDMETHOD.
  METHOD load_data.
  ENDMETHOD.
  METHOD get_where_clause.
  ENDMETHOD.
  METHOD lif_intf~run.
  ENDMETHOD.
ENDCLASS.`;

  const program = (body: string): string => `
INTERFACE lif_intf.
  METHODS run.
ENDINTERFACE.
${superClass}

CLASS lcl_sub DEFINITION INHERITING FROM lcl_super.
  PUBLIC SECTION.
    METHODS constructor.
    METHODS load_data REDEFINITION.
    METHODS lif_intf~run REDEFINITION.
ENDCLASS.

CLASS lcl_sub IMPLEMENTATION.
  METHOD constructor.
    super->constructor( ).
  ENDMETHOD.
  METHOD load_data.
${body}
  ENDMETHOD.
  METHOD lif_intf~run.
    super->lif_intf~run( ).
  ENDMETHOD.
ENDCLASS.`;

  const message = "SUPER-> can only be used to call the previous implementation of the same method";

  it("ok, the previous implementation of the same method", () => {
    const issues = runProgram(program(`    super->load_data( ).`));
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, CALL METHOD of the same method", () => {
    const issues = runProgram(program(`    CALL METHOD super->load_data.`));
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, another method via me->", () => {
    const issues = runProgram(program(`    DATA(lv_where) = me->get_where_clause( ).`));
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("error, functional call of another method", () => {
    const issues = runProgram(program(`    DATA(lv_where) = super->get_where_clause( ).`));
    expect(issues[0]?.getMessage()).to.equal(message);
  });

  it("error, statement call of another method", () => {
    const issues = runProgram(program(`    super->get_where_clause( ).`));
    expect(issues[0]?.getMessage()).to.equal(message);
  });

  it("error, CALL METHOD of another method", () => {
    const issues = runProgram(program(`    CALL METHOD super->get_where_clause.`));
    expect(issues[0]?.getMessage()).to.equal(message);
  });

  it("error, the constructor from another method", () => {
    const issues = runProgram(program(`    super->constructor( ).`));
    expect(issues[0]?.getMessage()).to.equal(message);
  });

  it("error, a method that is not a redefinition", () => {
    const abap = `
CLASS lcl_super DEFINITION.
  PROTECTED SECTION.
    METHODS instance_method.
ENDCLASS.

CLASS lcl_super IMPLEMENTATION.
  METHOD instance_method.
  ENDMETHOD.
ENDCLASS.

CLASS lcl_sub DEFINITION INHERITING FROM lcl_super.
  PUBLIC SECTION.
    METHODS other.
ENDCLASS.

CLASS lcl_sub IMPLEMENTATION.
  METHOD other.
    super->instance_method( ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(message);
  });
});

describe("syntax.ts, SUPER-> calling another method, aliases", () => {
  const program = (runBody: string, loadBody: string): string => `
INTERFACE lif_intf.
  METHODS run.
ENDINTERFACE.

CLASS lcl_super DEFINITION.
  PUBLIC SECTION.
    INTERFACES lif_intf.
    ALIASES run FOR lif_intf~run.
    METHODS load_data.
ENDCLASS.

CLASS lcl_super IMPLEMENTATION.
  METHOD lif_intf~run.
  ENDMETHOD.
  METHOD load_data.
  ENDMETHOD.
ENDCLASS.

CLASS lcl_sub DEFINITION INHERITING FROM lcl_super.
  PUBLIC SECTION.
    METHODS lif_intf~run REDEFINITION.
    METHODS load_data REDEFINITION.
ENDCLASS.

CLASS lcl_sub IMPLEMENTATION.
  METHOD lif_intf~run.
${runBody}
  ENDMETHOD.
  METHOD load_data.
${loadBody}
  ENDMETHOD.
ENDCLASS.`;

  it("ok, the alias of the same interface method", () => {
    const issues = runProgram(program(`    super->run( ).`, ``));
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, CALL METHOD via the alias of the same interface method", () => {
    const issues = runProgram(program(`    CALL METHOD super->run.`, ``));
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("error, the alias of another method", () => {
    const issues = runProgram(program(``, `    super->run( ).`));
    expect(issues[0]?.getMessage()).to.equal("SUPER-> can only be used to call the previous implementation of the same method");
  });
});

describe("syntax.ts, special test methods called directly", () => {
  const program = (setupBody: string, testBody: string): string => `
CLASS ltcl_test DEFINITION FOR TESTING RISK LEVEL HARMLESS DURATION SHORT FINAL.
  PRIVATE SECTION.
    CLASS-METHODS class_setup.
    CLASS-METHODS class_teardown.
    METHODS setup.
    METHODS teardown.
    METHODS helper.
    METHODS test01 FOR TESTING.
ENDCLASS.

CLASS ltcl_test IMPLEMENTATION.
  METHOD class_setup.
  ENDMETHOD.
  METHOD class_teardown.
  ENDMETHOD.
  METHOD setup.
${setupBody}
  ENDMETHOD.
  METHOD teardown.
  ENDMETHOD.
  METHOD helper.
  ENDMETHOD.
  METHOD test01.
${testBody}
  ENDMETHOD.
ENDCLASS.`;

  it("error, teardown( ) in setup", () => {
    const issues = runProgram(program(`    teardown( ).`, ``));
    expect(issues[0]?.getMessage()).to.equal(`The special method "TEARDOWN" cannot be called directly`);
  });

  it("error, me->teardown( ) in setup", () => {
    const issues = runProgram(program(`    me->teardown( ).`, ``));
    expect(issues[0]?.getMessage()).to.equal(`The special method "TEARDOWN" cannot be called directly`);
  });

  it("error, CALL METHOD teardown in setup", () => {
    const issues = runProgram(program(`    CALL METHOD teardown.`, ``));
    expect(issues[0]?.getMessage()).to.equal(`The special method "TEARDOWN" cannot be called directly`);
  });

  it("error, setup( ) in a test method", () => {
    const issues = runProgram(program(``, `    setup( ).`));
    expect(issues[0]?.getMessage()).to.equal(`The special method "SETUP" cannot be called directly`);
  });

  it("error, class_setup( ) in a test method", () => {
    const issues = runProgram(program(``, `    class_setup( ).`));
    expect(issues[0]?.getMessage()).to.equal(`The special method "CLASS_SETUP" cannot be called directly`);
  });

  it("error, class_teardown( ) via the class name", () => {
    const issues = runProgram(program(``, `    ltcl_test=>class_teardown( ).`));
    expect(issues[0]?.getMessage()).to.equal(`The special method "CLASS_TEARDOWN" cannot be called directly`);
  });

  it("ok, another method in setup", () => {
    const issues = runProgram(program(`    helper( ).`, ``));
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, a method named setup in a class that is not for testing", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS setup.
    METHODS run.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD setup.
  ENDMETHOD.
  METHOD run.
    setup( ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });
});

describe("syntax.ts, NEW dereferenced directly", () => {
  const message = "NEW cannot be dereferenced directly";
  const lcl = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    DATA mv_value TYPE i.
    METHODS get_ref RETURNING VALUE(rr) TYPE REF TO i.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD get_ref.
    rr = REF #( mv_value ).
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.`;

  it("error, NEW i( )->* at v758", () => {
    const issues = runProgram(`DATA(lv) = NEW i( 7 )->*.`, [], Release.v758);
    expect(issues[0]?.getMessage()).to.equal(message);
  });

  it("error, NEW i( )->* as WRITE operand at v758", () => {
    const issues = runProgram(`WRITE NEW i( 7 )->*.`, [], Release.v758);
    expect(issues[0]?.getMessage()).to.equal(message);
  });

  it("error, NEW i( )->* in an arithmetic expression at v758", () => {
    const issues = runProgram(`DATA lv TYPE i.
lv = NEW i( 7 )->* + 1.`, [], Release.v758);
    expect(issues[0]?.getMessage()).to.equal(message);
  });

  it("ok, a method call on NEW, dereferenced, at v758", () => {
    const issues = runProgram(lcl + `
  DATA(lv) = NEW lcl( )->get_ref( )->*.`, [], Release.v758);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, an attribute of NEW at v758", () => {
    const issues = runProgram(lcl + `
  DATA(lv) = NEW lcl( )->mv_value.`, [], Release.v758);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, a reference from NEW dereferenced afterwards", () => {
    const issues = runProgram(`DATA(lr) = NEW i( 7 ).
DATA(lv) = lr->*.`, [], Release.v758);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });
});

describe("syntax.ts, built-in function as the operand of IS INITIAL", () => {
  const program = (cond: string): string => `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS get_text RETURNING VALUE(r) TYPE string.
    METHODS run.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD get_text.
  ENDMETHOD.
  METHOD run.
    DATA lv_s TYPE string.
    DATA lt TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
    IF ${cond}.
    ENDIF.
  ENDMETHOD.
ENDCLASS.`;

  it("error, condense( ) IS INITIAL", () => {
    const issues = runProgram(program(`condense( lv_s ) IS INITIAL`));
    expect(issues[0]?.getMessage()).to.equal(`Built-in function "condense" cannot be the operand of IS INITIAL`);
  });

  it("error, to_upper( ) IS NOT INITIAL", () => {
    const issues = runProgram(program(`to_upper( lv_s ) IS NOT INITIAL`));
    expect(issues[0]?.getMessage()).to.equal(`Built-in function "to_upper" cannot be the operand of IS INITIAL`);
  });

  it("error, xsdbool( ) IS INITIAL", () => {
    const issues = runProgram(program(`xsdbool( lv_s = \`\` ) IS INITIAL`));
    expect(issues[0]?.getMessage()).to.equal(`Built-in function "xsdbool" cannot be the operand of IS INITIAL`);
  });

  it("ok, lines( ) IS INITIAL", () => {
    const issues = runProgram(program(`lines( lt ) IS INITIAL`));
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, strlen( ) IS INITIAL", () => {
    const issues = runProgram(program(`strlen( lv_s ) IS INITIAL`));
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, a table expression IS INITIAL", () => {
    const issues = runProgram(program(`lt[ 1 ] IS INITIAL`));
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, CONV IS INITIAL", () => {
    const issues = runProgram(program(`CONV string( lv_s ) IS INITIAL`));
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, a functional method call IS INITIAL", () => {
    const issues = runProgram(program(`get_text( ) IS INITIAL`));
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, condense( ) compared", () => {
    const issues = runProgram(program(`condense( lv_s ) = \`\``));
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, condense( ) IS INITIAL in open-abap", () => {
    const issues = runProgram(program(`condense( lv_s ) IS INITIAL`), [], Release["open-abap"]);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, a method named like a built-in function hides it", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS condense IMPORTING val TYPE string RETURNING VALUE(r) TYPE string.
    METHODS run.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD condense.
  ENDMETHOD.
  METHOD run.
    DATA lv_s TYPE string.
    IF condense( lv_s ) IS INITIAL.
    ENDIF.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });
});

describe("syntax.ts, APPEND to a hashed table", () => {
  const program = (code: string): string => `
TYPES: BEGIN OF ty_s,
         id   TYPE i,
         text TYPE string,
       END OF ty_s.
TYPES ty_hashed TYPE HASHED TABLE OF ty_s WITH UNIQUE KEY id.
DATA lt_map TYPE ty_hashed.
DATA lt_sorted TYPE SORTED TABLE OF ty_s WITH UNIQUE KEY id.
DATA lt_std TYPE STANDARD TABLE OF ty_s WITH DEFAULT KEY.
DATA ls TYPE ty_s.
${code}`;
  const message = "Implicit or explicit index operation on hashed table is not possible";

  it("error, APPEND wa TO hashed", () => {
    const issues = runProgram(program(`APPEND ls TO lt_map.`));
    expect(issues[0]?.getMessage()).to.equal(message);
  });

  it("error, APPEND wa TO hashed, declared inline", () => {
    const issues = runProgram(program(`DATA lt_inline TYPE HASHED TABLE OF ty_s WITH UNIQUE KEY id.
APPEND ls TO lt_inline.`));
    expect(issues[0]?.getMessage()).to.equal(message);
  });

  it("error, APPEND INITIAL LINE TO hashed", () => {
    const issues = runProgram(program(`APPEND INITIAL LINE TO lt_map.`));
    expect(issues[0]?.getMessage()).to.equal(message);
  });

  it("error, APPEND INITIAL LINE TO hashed ASSIGNING", () => {
    const issues = runProgram(program(`APPEND INITIAL LINE TO lt_map ASSIGNING FIELD-SYMBOL(<ls>).`));
    expect(issues[0]?.getMessage()).to.equal(message);
  });

  it("error, APPEND wa TO hashed REFERENCE INTO", () => {
    const issues = runProgram(program(`APPEND ls TO lt_map REFERENCE INTO DATA(lr).`));
    expect(issues[0]?.getMessage()).to.equal(message);
  });

  it("error, APPEND LINES OF TO hashed", () => {
    const issues = runProgram(program(`APPEND LINES OF lt_std TO lt_map.`));
    expect(issues[0]?.getMessage()).to.equal(message);
  });

  it("error, APPEND VALUE TO hashed", () => {
    const issues = runProgram(program(`APPEND VALUE #( id = 1 ) TO lt_map.`));
    expect(issues[0]?.getMessage()).to.equal(message);
  });

  it("error, APPEND TO a field symbol typed as hashed", () => {
    const issues = runProgram(program(`FIELD-SYMBOLS <lt> TYPE ty_hashed.
ASSIGN lt_map TO <lt>.
APPEND ls TO <lt>.`));
    expect(issues[0]?.getMessage()).to.equal(message);
  });

  it("error, APPEND TO a dereferenced data reference to a hashed table", () => {
    const issues = runProgram(program(`DATA lr_map TYPE REF TO ty_hashed.
CREATE DATA lr_map.
APPEND ls TO lr_map->*.`));
    expect(issues[0]?.getMessage()).to.equal(message);
  });

  it("error, APPEND TO a hashed table component", () => {
    const issues = runProgram(program(`DATA: BEGIN OF ls_deep,
        map TYPE ty_hashed,
      END OF ls_deep.
APPEND ls TO ls_deep-map.`));
    expect(issues[0]?.getMessage()).to.equal(message);
  });

  it("ok, APPEND TO standard", () => {
    const issues = runProgram(program(`APPEND ls TO lt_std.
APPEND INITIAL LINE TO lt_std ASSIGNING FIELD-SYMBOL(<ls>).
APPEND LINES OF lt_map TO lt_std.`));
    expect(issues.length).to.equal(0);
  });

  it("ok, APPEND TO sorted", () => {
    const issues = runProgram(program(`APPEND ls TO lt_sorted.
APPEND INITIAL LINE TO lt_sorted.
APPEND LINES OF lt_std TO lt_sorted.`));
    expect(issues.length).to.equal(0);
  });

  it("ok, INSERT INTO TABLE hashed", () => {
    const issues = runProgram(program(`INSERT ls INTO TABLE lt_map.
INSERT LINES OF lt_std INTO TABLE lt_map.`));
    expect(issues.length).to.equal(0);
  });

  it("ok, APPEND TO generic tables", () => {
    const issues = runProgram(`
FORM foo CHANGING ct_index TYPE INDEX TABLE ct_sorted TYPE SORTED TABLE.
  DATA ls TYPE i.
  FIELD-SYMBOLS <lt_index> TYPE INDEX TABLE.
  APPEND INITIAL LINE TO ct_index ASSIGNING FIELD-SYMBOL(<lv_index>).
  APPEND INITIAL LINE TO ct_sorted ASSIGNING FIELD-SYMBOL(<lv_sorted>).
  ASSIGN ct_index TO <lt_index>.
  APPEND ls TO <lt_index>.
ENDFORM.`);
    expect(issues.length).to.equal(0);
  });

  it("error, APPEND INITIAL LINE TO generic ANY TABLE parameter", () => {
    const issues = runProgram(`
FORM foo CHANGING ct_any TYPE ANY TABLE.
  APPEND INITIAL LINE TO ct_any ASSIGNING FIELD-SYMBOL(<lv_any>).
ENDFORM.`);
    expect(issues.length).to.equal(1);
    expect(issues[0]?.getMessage()).to.include("index operations cannot be used");
  });

  it("error, INSERT INTO ANY TABLE parameter INDEX", () => {
    const issues = runProgram(`
FORM foo CHANGING ct_any TYPE ANY TABLE.
  INSERT 1 INTO ct_any INDEX 1.
ENDFORM.`);
    expect(issues.length).to.equal(1);
    expect(issues[0]?.getMessage()).to.include("index operations cannot be used");
  });

  it("error, INSERT INTO ANY TABLE without INDEX inside LOOP", () => {
    const issues = runProgram(`
FORM foo CHANGING ct_any TYPE ANY TABLE.
  LOOP AT ct_any ASSIGNING FIELD-SYMBOL(<l>).
    INSERT <l> INTO ct_any.
  ENDLOOP.
ENDFORM.`);
    expect(issues.length).to.equal(1);
    expect(issues[0]?.getMessage()).to.include("index operations cannot be used");
  });

  it("error, INSERT INITIAL LINE INTO ANY TABLE field symbol INDEX", () => {
    const issues = runProgram(`
FIELD-SYMBOLS <lt_any> TYPE ANY TABLE.
INSERT INITIAL LINE INTO <lt_any> INDEX 1 ASSIGNING FIELD-SYMBOL(<lv_any>).`);
    expect(issues.length).to.equal(1);
    expect(issues[0]?.getMessage()).to.include("index operations cannot be used");
  });

  it("error, INSERT LINES OF INTO ANY TABLE INDEX", () => {
    const issues = runProgram(`
FORM foo USING it_std TYPE STANDARD TABLE CHANGING ct_any TYPE ANY TABLE.
  INSERT LINES OF it_std INTO ct_any INDEX 1.
ENDFORM.`);
    expect(issues.length).to.equal(1);
    expect(issues[0]?.getMessage()).to.include("index operations cannot be used");
  });

  it("ok, INSERT INTO TABLE ANY TABLE, INSERT INTO INDEX TABLE INDEX", () => {
    const issues = runProgram(`
FORM foo CHANGING ct_any TYPE ANY TABLE ct_index TYPE INDEX TABLE.
  INSERT 1 INTO TABLE ct_any.
  INSERT INITIAL LINE INTO TABLE ct_any.
  INSERT 1 INTO ct_index INDEX 1.
ENDFORM.`);
    expect(issues.length).to.equal(0);
  });

  it("error, APPEND TO ANY TABLE field symbol", () => {
    const issues = runProgram(`
DATA ls TYPE i.
FIELD-SYMBOLS <lt_any> TYPE ANY TABLE.
APPEND ls TO <lt_any>.`);
    expect(issues.length).to.equal(1);
    expect(issues[0]?.getMessage()).to.include("index operations cannot be used");
  });

  it("error, APPEND TO generic HASHED TABLE", () => {
    const issues = runProgram(`
FORM foo CHANGING ct_hashed TYPE HASHED TABLE.
  APPEND INITIAL LINE TO ct_hashed ASSIGNING FIELD-SYMBOL(<lv_hashed>).
ENDFORM.`);
    expect(issues.length).to.equal(1);
  });

  it("error, SORT generic SORTED TABLE", () => {
    const issues = runProgram(`
FORM foo CHANGING ct_sorted TYPE SORTED TABLE.
  SORT ct_sorted.
ENDFORM.`);
    expect(issues.length).to.equal(1);
  });

  it("ok, APPEND TO a void type", () => {
    const issues = runProgram(`
DATA lt_void TYPE void_hashed_tt.
DATA ls TYPE i.
APPEND ls TO lt_void.
APPEND INITIAL LINE TO lt_void.`);
    expect(issues.length).to.equal(0);
  });

  it("ok, APPEND TO an unknown type", () => {
    const issues = runProgram(`
DATA lt_unknown TYPE zunknown_hashed_tt.
DATA ls TYPE i.
APPEND ls TO lt_unknown.
APPEND INITIAL LINE TO lt_unknown.`);
    expect(issues.length).to.equal(0);
  });

  it("ok, abs() with int8", () => {
    const issues = runProgram(`
DATA lv TYPE int8.
WRITE abs( lv ).`);
    expect(issues.length).to.equal(0);
  });

  const emlDDLS = `define root view entity zi_eml_travel as select from ztravel {
  key travel_id
}`;
  const emlBDEF = `managed implementation in class zbp_i_eml_travel unique;
define behavior for zi_eml_travel alias ztravel
lock master
{
  create;
  update;
}`;
  const emlPool = `CLASS zbp_i_eml_travel DEFINITION PUBLIC ABSTRACT FINAL FOR BEHAVIOR OF zi_eml_travel.
ENDCLASS.
CLASS zbp_i_eml_travel IMPLEMENTATION.
ENDCLASS.`;

  it("READ ENTITIES OF, behavior definition not found", () => {
    const issues = runProgram(`
READ ENTITIES OF zr4_missing
  ENTITY Item
  ALL FIELDS WITH VALUE #( ( id = 1 ) )
  RESULT DATA(items).`);
    expect(issues[0]?.getMessage()).to.equal(`Behavior definition "zr4_missing" not found`);
  });

  it("READ ENTITIES OF, behavior definition outside error namespace", () => {
    const issues = runProgram(`
READ ENTITIES OF i_void_entity
  ENTITY Item
  ALL FIELDS WITH VALUE #( ( id = 1 ) )
  RESULT DATA(items).`);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("READ ENTITIES OF, behavior definition found", () => {
    const issues = runMulti([
      {filename: "zi_eml_travel.ddls.asddls", contents: emlDDLS},
      {filename: "zi_eml_travel.bdef.asbdef", contents: emlBDEF},
      {filename: "zfoobar.prog.abap", contents: `
READ ENTITIES OF zi_eml_travel
  ENTITY travel
  ALL FIELDS WITH VALUE #( ( travel_id = 1 ) )
  RESULT DATA(items).`},
    ]);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("MODIFY ENTITIES OF, behavior definition not found", () => {
    const issues = runProgram(`
DATA lt_create TYPE voided.
MODIFY ENTITIES OF zi_missing_bdef
  ENTITY travel
  CREATE FROM lt_create
  FAILED DATA(failed).`);
    expect(issues[0]?.getMessage()).to.equal(`Behavior definition "zi_missing_bdef" not found`);
  });

  it("MODIFY ENTITY, entity not found", () => {
    const issues = runProgram(`
DATA lt_create TYPE voided.
MODIFY ENTITY zi_missing_entity
  CREATE FROM lt_create
  FAILED DATA(failed).`);
    expect(issues[0]?.getMessage()).to.equal(`Entity "zi_missing_entity" not found`);
  });

  it("READ ENTITY IN LOCAL MODE, alias in behavior pool", () => {
    const localsImp = `
CLASS lhc_travel DEFINITION.
  PRIVATE SECTION.
    METHODS read_it.
ENDCLASS.
CLASS lhc_travel IMPLEMENTATION.
  METHOD read_it.
    DATA keys TYPE voided.
    READ ENTITY IN LOCAL MODE ztravel
      ALL FIELDS WITH CORRESPONDING #( keys )
      RESULT DATA(items).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runMulti([
      {filename: "zi_eml_travel.ddls.asddls", contents: emlDDLS},
      {filename: "zi_eml_travel.bdef.asbdef", contents: emlBDEF},
      {filename: "zbp_i_eml_travel.clas.abap", contents: emlPool},
      {filename: "zbp_i_eml_travel.clas.locals_imp.abap", contents: localsImp},
    ]);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("error, classic RAISE in method with class based exceptions", () => {
    const issues = runProgram(`
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS bar RAISING cx_static_check.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD bar.
    RAISE classic.
  ENDMETHOD.
ENDCLASS.`);
    expect(issues.length).to.equal(1);
  });

  it("error, MESSAGE RAISING classic in method with class based exceptions", () => {
    const issues = runProgram(`
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS bar RAISING cx_static_check.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD bar.
    MESSAGE e000(abc) RAISING classic.
  ENDMETHOD.
ENDCLASS.`);
    expect(issues.length).to.equal(1);
  });

  it("INSERT LINES OF into table with header line", () => {
    const abap = `
TYPES: BEGIN OF ty_row,
         field TYPE c LENGTH 10,
       END OF ty_row.
DATA lt_header TYPE STANDARD TABLE OF ty_row WITH HEADER LINE.
DATA lt_plain TYPE STANDARD TABLE OF ty_row.
INSERT LINES OF lt_plain INTO TABLE lt_header.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("error, to_upper with a structure", () => {
    const abap = `
DATA: BEGIN OF bar,
        foo TYPE c LENGTH 10,
      END OF bar.
WRITE to_upper( bar ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.not.equal(undefined);
  });

  it("error, to_upper with a structure, named parameter", () => {
    const abap = `
DATA: BEGIN OF bar,
        foo TYPE c LENGTH 10,
      END OF bar.
WRITE to_upper( val = bar ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.not.equal(undefined);
  });

  it("structure with unnamed field", () => {
    const abap = `
DATA: BEGIN OF str,
        (1024),
      END OF str.
CLEAR str.
WRITE str.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });
});

describe("syntax.ts, object component selector after table expression", () => {
  const message = "after table expression not possible below v750";

  const decl = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    DATA attr TYPE i.
    DATA mt TYPE STANDARD TABLE OF REF TO lcl WITH DEFAULT KEY.
    METHODS stringify RETURNING VALUE(rv) TYPE string.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD stringify.
  ENDMETHOD.
ENDCLASS.
TYPES: BEGIN OF ty,
         o_json TYPE REF TO lcl,
         comp   TYPE i,
       END OF ty.
DATA lt_js TYPE STANDARD TABLE OF ty WITH DEFAULT KEY.
DATA lt_ref TYPE STANDARD TABLE OF REF TO lcl WITH DEFAULT KEY.
DATA lo TYPE REF TO lcl.
DATA ls TYPE ty.
DATA lv_string TYPE string.
DATA lv_int TYPE i.`;

  const errors = [
    "lv_string = lt_js[ 1 ]-o_json->stringify( ).",
    "lv_string = lt_ref[ 1 ]->stringify( ).",
    "lv_string = lo->mt[ 1 ]->stringify( ).",
    "lt_js[ 1 ]-o_json->stringify( ).",
    "lv_int = lt_js[ 1 ]-o_json->attr.",
    "lv_int = lt_ref[ 1 ]->attr.",
    "lt_js[ 1 ]-o_json->attr = 2.",
    "lt_ref[ 1 ]->attr = 2.",
  ];

  const fine = [
    "lv_int = lt_js[ 1 ]-comp.",
    "lv_string = ls-o_json->stringify( ).",
    "lv_int = lo->attr.",
    "lo->mt[ 1 ] = lo.",
    "DATA(lo_json) = lt_js[ 1 ]-o_json.",
    "lv_string = CAST lcl( lt_ref[ 1 ] )->stringify( ).",
  ];

  for (const abap of errors) {
    it("error on 740sp08: " + abap, () => {
      const issues = runProgram(decl + "\n" + abap, [], Release.v740sp08);
      expect(issues[0]?.getMessage()).to.include(message);
    });

    it("ok on 750: " + abap, () => {
      const issues = runProgram(decl + "\n" + abap, [], Release.v750);
      expect(issues[0]?.getMessage()).to.equal(undefined);
    });

    it("ok on Cloud: " + abap, () => {
      const issues = runProgram(decl + "\n" + abap, [], undefined, undefined, LanguageVersion.Cloud);
      expect(issues[0]?.getMessage()).to.equal(undefined);
    });
  }

  for (const abap of fine) {
    it("ok on 740sp08: " + abap, () => {
      const issues = runProgram(decl + "\n" + abap, [], Release.v740sp08);
      expect(issues[0]?.getMessage()).to.equal(undefined);
    });
  }
});

describe("syntax.ts, functional call with EXPORTING, incompatible parameter", () => {
  it("reports only the incompatible parameter", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    TYPES ty_c40 TYPE c LENGTH 40.
    TYPES ty_c18 TYPE c LENGTH 18.
    METHODS run.
    METHODS foo
      IMPORTING i_material TYPE ty_c40
      RETURNING VALUE(rv)  TYPE i.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD run.
    DATA lv TYPE ty_c18.
    IF foo( EXPORTING i_material = lv ) = 2.
    ENDIF.
  ENDMETHOD.
  METHOD foo.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.map(i => i.getMessage())).to.deep.equal(["Method parameter type not compatible, I_MATERIAL"]);
  });
});

describe("syntax.ts, full length on packed field", () => {
  it("WRITE full length of packed field, NO-ZERO NO-GAP", () => {
    const abap = `
DATA pdvs(5) TYPE p DECIMALS 0.
WRITE pdvs(5) NO-ZERO NO-GAP.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("inline declaration from full length of packed field", () => {
    const abap = `
DATA pdvs(5) TYPE p DECIMALS 0.
DATA(sdf) = pdvs(5).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });
});

describe("syntax.ts, subclass constructor must call SUPER->CONSTRUCTOR", () => {
  const missing = "The constructor of a subclass must call SUPER->CONSTRUCTOR";
  const early = "Instance attributes, instance methods and ME can only be accessed after SUPER->CONSTRUCTOR is called";

  function program(body: string): string {
    return `
CLASS lcl_super DEFINITION.
  PUBLIC SECTION.
    DATA mv_super TYPE i.
    METHODS constructor IMPORTING iv_value TYPE i OPTIONAL.
    METHODS super_method.
ENDCLASS.

CLASS lcl_super IMPLEMENTATION.
  METHOD constructor.
  ENDMETHOD.
  METHOD super_method.
  ENDMETHOD.
ENDCLASS.

CLASS lcl_sub DEFINITION INHERITING FROM lcl_super.
  PUBLIC SECTION.
    DATA mv_value TYPE i.
    CLASS-DATA gv_value TYPE i.
    METHODS constructor IMPORTING iv_value TYPE i OPTIONAL.
    METHODS instance_method.
    CLASS-METHODS static_method.
ENDCLASS.

CLASS lcl_sub IMPLEMENTATION.
  METHOD constructor.
${body}
  ENDMETHOD.
  METHOD instance_method.
  ENDMETHOD.
  METHOD static_method.
  ENDMETHOD.
ENDCLASS.`;
  }

  it("ok, super constructor called first", () => {
    const issues = runProgram(program(`
    super->constructor( ).
    mv_value = iv_value.
    instance_method( ).
    me->instance_method( ).
    mv_super = 2.`));
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, CALL METHOD super->constructor", () => {
    const issues = runProgram(program(`
    CALL METHOD super->constructor.
    mv_value = iv_value.`));
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, static members and local variables before the call", () => {
    const issues = runProgram(program(`
    DATA lv_local TYPE i.
    lv_local = iv_value.
    gv_value = lv_local.
    lcl_sub=>gv_value = 2.
    static_method( ).
    super->constructor( ).`));
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, declarations typed via instance attributes before the call", () => {
    const issues = runProgram(program(`
    DATA lv_like LIKE mv_value.
    DATA lv_super LIKE mv_super.
    TYPES ty_like LIKE mv_value.
    FIELD-SYMBOLS <lv_value> LIKE mv_value.
    DATA: BEGIN OF ls_struc,
            field LIKE mv_value,
          END OF ls_struc.
    super->constructor( ).`));
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, abapGit example, DATA LIKE LINE OF before the call", () => {
    const abap = `
CLASS lcl_super DEFINITION.
  PUBLIC SECTION.
    METHODS constructor.
ENDCLASS.
CLASS lcl_super IMPLEMENTATION.
  METHOD constructor.
  ENDMETHOD.
ENDCLASS.

CLASS lcl_sub DEFINITION INHERITING FROM lcl_super.
  PUBLIC SECTION.
    TYPES: BEGIN OF ty_file,
             file TYPE string,
           END OF ty_file.
    DATA mt_files TYPE STANDARD TABLE OF ty_file WITH DEFAULT KEY.
    METHODS constructor IMPORTING is_file TYPE string.
ENDCLASS.
CLASS lcl_sub IMPLEMENTATION.
  METHOD constructor.
    DATA ls_file LIKE LINE OF mt_files.
    super->constructor( ).
    ls_file-file = is_file.
    INSERT ls_file INTO TABLE mt_files.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, static members via me-> before the call", () => {
    const issues = runProgram(program(`
    me->gv_value = 2.
    me->static_method( ).
    super->constructor( ).`));
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  function interfaceProgram(body: string): string {
    return `
INTERFACE lif_destination.
  TYPES ty_type TYPE string.
  DATA type TYPE ty_type READ-ONLY.
ENDINTERFACE.

INTERFACE lif_destination_rfc.
  INTERFACES lif_destination.
  CONSTANTS type TYPE lif_destination=>ty_type VALUE 'RFC'.
ENDINTERFACE.

CLASS lcl_destination DEFINITION ABSTRACT.
  PUBLIC SECTION.
    INTERFACES lif_destination.
    METHODS constructor IMPORTING type LIKE lif_destination~type.
ENDCLASS.

CLASS lcl_destination IMPLEMENTATION.
  METHOD constructor.
    lif_destination~type = type.
  ENDMETHOD.
ENDCLASS.

CLASS lcl_destination_rfc DEFINITION INHERITING FROM lcl_destination.
  PUBLIC SECTION.
    INTERFACES lif_destination_rfc.
    METHODS constructor.
ENDCLASS.

CLASS lcl_destination_rfc IMPLEMENTATION.
  METHOD constructor.
${body}
  ENDMETHOD.
ENDCLASS.`;
  }

  it("ok, interface constant via me-> passed to the super constructor", () => {
    const issues = runProgram(interfaceProgram(`
    super->constructor( me->lif_destination_rfc~type ).`));
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, interface constant passed to the super constructor", () => {
    const issues = runProgram(interfaceProgram(`
    super->constructor( lif_destination_rfc~type ).`));
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, interface attribute passed to the super constructor", () => {
    const issues = runProgram(interfaceProgram(`
    super->constructor( me->lif_destination~type ).`));
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("error, interface attribute via me-> read before the call", () => {
    const issues = runProgram(interfaceProgram(`
    DATA(lv_type) = me->lif_destination~type.
    super->constructor( lv_type ).`));
    expect(issues.map(i => i.getMessage())).to.deep.equal([early]);
  });

  it("error, interface attribute read before the call", () => {
    const issues = runProgram(interfaceProgram(`
    DATA(lv_type) = lif_destination~type.
    super->constructor( lv_type ).`));
    expect(issues.map(i => i.getMessage())).to.deep.equal([early]);
  });

  it("ok, instance members of another object before the call", () => {
    const issues = runProgram(program(`
    DATA lo_other TYPE REF TO lcl_sub.
    lo_other->mv_value = 2.
    lo_other->instance_method( ).
    super->constructor( ).`));
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, class without super class", () => {
    const abap = `
CLASS lcl_class DEFINITION.
  PUBLIC SECTION.
    DATA mv_value TYPE i.
    METHODS constructor.
ENDCLASS.

CLASS lcl_class IMPLEMENTATION.
  METHOD constructor.
    mv_value = 2.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, super constructor with parameters", () => {
    const issues = runProgram(program(`
    super->constructor( iv_value ).
    mv_value = iv_value.`));
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("error, super constructor not called", () => {
    const issues = runProgram(program(``));
    expect(issues[0]?.getMessage()).to.equal(missing);
    expect(issues.length).to.equal(1);
  });

  it("error, the example from the issue", () => {
    const issues = runProgram(program(`
    mv_value = iv_value.
    mv_super = iv_value.`));
    expect(issues.map(i => i.getMessage())).to.deep.equal([missing]);
  });

  it("error, only the first early access is reported", () => {
    const issues = runProgram(program(`
    mv_value = iv_value.
    mv_super = iv_value.
    instance_method( ).
    super->constructor( ).`));
    expect(issues.map(i => i.getMessage())).to.deep.equal([early]);
    expect(issues[0].getStart().getRow()).to.equal(28);
  });

  it("error, attribute written before the call", () => {
    const issues = runProgram(program(`
    mv_value = iv_value.
    super->constructor( ).`));
    expect(issues.map(i => i.getMessage())).to.deep.equal([early]);
  });

  it("error, inherited attribute read before the call", () => {
    const issues = runProgram(program(`
    DATA(lv_value) = mv_super.
    super->constructor( ).`));
    expect(issues.map(i => i.getMessage())).to.deep.equal([early]);
  });

  it("error, instance method called before the call", () => {
    const issues = runProgram(program(`
    instance_method( ).
    super->constructor( ).`));
    expect(issues.map(i => i.getMessage())).to.deep.equal([early]);
  });

  it("error, inherited instance method called via me-> before the call", () => {
    const issues = runProgram(program(`
    me->super_method( ).
    super->constructor( ).`));
    expect(issues.map(i => i.getMessage())).to.deep.equal([early]);
  });

  it("error, ME used before the call", () => {
    const issues = runProgram(program(`
    DATA lo_ref TYPE REF TO lcl_sub.
    lo_ref = me.
    super->constructor( ).`));
    expect(issues.map(i => i.getMessage())).to.deep.equal([early]);
  });

  it("ok, instance attribute passed to the super constructor", () => {
    const issues = runProgram(program(`
    super->constructor( mv_value ).`));
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, inherited instance attribute passed to the super constructor, open-abap example", () => {
    const issues = runProgram(program(`
    super->constructor( iv_value = mv_super ).`));
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("error, global class", () => {
    const zcl_super = `
CLASS zcl_super DEFINITION PUBLIC.
  PUBLIC SECTION.
ENDCLASS.
CLASS zcl_super IMPLEMENTATION.
ENDCLASS.`;
    const zcl_sub = `
CLASS zcl_sub DEFINITION PUBLIC INHERITING FROM zcl_super.
  PUBLIC SECTION.
    METHODS constructor.
  PRIVATE SECTION.
    DATA mv_value TYPE i.
ENDCLASS.
CLASS zcl_sub IMPLEMENTATION.
  METHOD constructor.
    mv_value = 2.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runMulti([
      {filename: "zcl_super.clas.abap", contents: zcl_super},
      {filename: "zcl_sub.clas.abap", contents: zcl_sub}]);
    expect(issues.map(i => i.getMessage())).to.deep.equal([missing]);
  });
});
describe("syntax.ts, RAISE EXCEPTION abstract class", () => {
  it("RAISE EXCEPTION TYPE abstract class, error", () => {
    const abap = `
CLASS lcx_abstract DEFINITION ABSTRACT.
ENDCLASS.
CLASS lcx_abstract IMPLEMENTATION.
ENDCLASS.

START-OF-SELECTION.
  RAISE EXCEPTION TYPE lcx_abstract.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal("lcx_abstract is abstract, cannot be instantiated");
  });

  it("RAISE EXCEPTION TYPE non-abstract class, ok", () => {
    const abap = `
CLASS lcx_concrete DEFINITION.
ENDCLASS.
CLASS lcx_concrete IMPLEMENTATION.
ENDCLASS.

START-OF-SELECTION.
  RAISE EXCEPTION TYPE lcx_concrete.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("RAISE EXCEPTION TYPE global abstract class, error", () => {
    const clas = `CLASS cx_sy_file_access_error DEFINITION PUBLIC ABSTRACT CREATE PUBLIC.
ENDCLASS.
CLASS cx_sy_file_access_error IMPLEMENTATION.
ENDCLASS.`;
    const prog = `RAISE EXCEPTION TYPE cx_sy_file_access_error.`;
    const issues = runMulti([
      {filename: "cx_sy_file_access_error.clas.abap", contents: clas},
      {filename: "zfoo.prog.abap", contents: prog}]);
    expect(issues.map(i => i.getMessage())).to.deep.equal(["cx_sy_file_access_error is abstract, cannot be instantiated"]);
  });
});

describe("syntax.ts, VALUE row compatibility", () => {
  it("VALUE, character literal row into table of xstring, error", () => {
    const abap = `
DATA lt_hex TYPE STANDARD TABLE OF xstring WITH DEFAULT KEY.
lt_hex = VALUE #( ( '0000000000000001' ) ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal("VALUE, source type CharacterType not compatible with XStringType");
  });
});

describe("syntax.ts, VALUE integer literal row into packed line type", () => {
  const types = `
TYPES ty_value TYPE p LENGTH 16 DECIMALS 2.
TYPES ty_t_value TYPE STANDARD TABLE OF ty_value WITH DEFAULT KEY.
TYPES ty_whole TYPE p LENGTH 8 DECIMALS 0.
TYPES ty_t_whole TYPE STANDARD TABLE OF ty_whole WITH DEFAULT KEY.
TYPES: BEGIN OF ty_s,
         values TYPE ty_t_value,
       END OF ty_s.
DATA lt_value TYPE ty_t_value.
DATA lv_value TYPE ty_value.`;

  it("VALUE typed, integer literal rows, error", () => {
    const abap = types + `
lt_value = VALUE ty_t_value( ( 35 ) ( 9 ) ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal("VALUE, source type i not compatible with row type p LENGTH 16 DECIMALS 2");
  });

  it("VALUE #, integer literal row into a component, error", () => {
    const abap = types + `
DATA ls TYPE ty_s.
ls-values = VALUE #( ( 30 ) ( 10 ) ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal("VALUE, source type i not compatible with row type p LENGTH 16 DECIMALS 2");
  });

  it("VALUE, CONV row, packed variable row, ok", () => {
    const abap = types + `
lt_value = VALUE ty_t_value( ( CONV ty_value( 35 ) ) ( lv_value ) ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("VALUE, integer literal row into packed without decimals, not reported", () => {
    const abap = types + `
DATA lt_whole TYPE ty_t_whole.
lt_whole = VALUE ty_t_whole( ( 35 ) ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("assignment of an integer literal to packed, ok", () => {
    const abap = types + `
lv_value = 35.
APPEND 35 TO lt_value.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });
});

describe("syntax.ts, APPEND table expression target", () => {
  const types = `
TYPES: BEGIN OF ty_group,
         rows TYPE STANDARD TABLE OF i WITH DEFAULT KEY,
       END OF ty_group.
DATA mt_groups TYPE STANDARD TABLE OF ty_group WITH DEFAULT KEY.
DATA lv_index TYPE i.
DATA lo_row TYPE i.`;

  it("APPEND TO table expression, error", () => {
    const abap = types + `
APPEND lo_row TO mt_groups[ lv_index ]-rows.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal("APPEND, table expression not allowed in target");
  });

  it("APPEND TO field symbol, ok", () => {
    const abap = types + `
FIELD-SYMBOLS <ls_group> LIKE LINE OF mt_groups.
READ TABLE mt_groups INDEX lv_index ASSIGNING <ls_group>.
APPEND lo_row TO <ls_group>-rows.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });
});

describe("syntax.ts, LOOP WHERE offset on a string component", () => {
  const msg = "Offsets or lengths cannot be specified for fields of type \"STRING\" or \"XSTRING\" in the current statement";
  const types = `
TYPES: BEGIN OF ty_field,
         name  TYPE string,
         raw   TYPE xstring,
         code  TYPE c LENGTH 10,
         num   TYPE n LENGTH 4,
       END OF ty_field.
DATA lt_field TYPE STANDARD TABLE OF ty_field WITH EMPTY KEY.
DATA ls_field TYPE ty_field.
DATA lt_string TYPE STANDARD TABLE OF string WITH EMPTY KEY.
DATA lv_string TYPE string.`;

  it("length on a string component, error", () => {
    const abap = types + `
LOOP AT lt_field INTO ls_field WHERE name(1) <> \`%\`.
ENDLOOP.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(msg);
  });

  it("offset and length on a string component after AND, error", () => {
    const abap = types + `
LOOP AT lt_field INTO ls_field WHERE code = 'A' AND name+1(2) = 'BC'.
ENDLOOP.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(msg);
  });

  it("length on an xstring component, error", () => {
    const abap = types + `
LOOP AT lt_field INTO ls_field WHERE raw(1) = '00'.
ENDLOOP.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(msg);
  });

  it("length on table_line of a string table, error", () => {
    const abap = types + `
LOOP AT lt_string INTO lv_string WHERE table_line(1) = 'a'.
ENDLOOP.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(msg);
  });

  it("offset and length on c and n components, ok", () => {
    const abap = types + `
LOOP AT lt_field INTO ls_field WHERE code(1) = 'A' AND num+2(2) = '01'.
ENDLOOP.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("string component without offset, and an offset on a string outside the WHERE, ok", () => {
    const abap = types + `
LOOP AT lt_field INTO ls_field WHERE name <> \`%\`.
  IF ls_field-name(1) = 'x'.
    lv_string = ls_field-name+1(2).
  ENDIF.
ENDLOOP.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });
});

describe("syntax.ts, csequence parameter", () => {
  const lcl = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    TYPES: BEGIN OF ty_flat,
             a TYPE c LENGTH 2,
             b TYPE c LENGTH 3,
           END OF ty_flat.
    CLASS-METHODS quote IMPORTING val TYPE csequence RETURNING VALUE(result) TYPE string.
    CLASS-METHODS like IMPORTING val TYPE clike RETURNING VALUE(result) TYPE string.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD quote.
    result = val.
  ENDMETHOD.
  METHOD like.
    result = val.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  DATA lv_date TYPE d.
  DATA lv_time TYPE t.
  DATA lv_numc TYPE n LENGTH 10.
  DATA lv_char TYPE c LENGTH 10.
  DATA lv_string TYPE string.
  DATA ls_flat TYPE lcl=>ty_flat.
  DATA lv_result TYPE string.`;

  it("TYPE d into csequence, error", () => {
    const issues = runProgram(lcl + `
  lv_result = lcl=>quote( lv_date ).`);
    expect(issues[0]?.getMessage()).to.include("not compatible");
  });

  it("TYPE t into csequence, error", () => {
    const issues = runProgram(lcl + `
  lv_result = lcl=>quote( val = lv_time ).`);
    expect(issues[0]?.getMessage()).to.include("not compatible");
  });

  it("TYPE n into csequence, error", () => {
    const issues = runProgram(lcl + `
  lv_result = lcl=>quote( lv_numc ).`);
    expect(issues[0]?.getMessage()).to.include("not compatible");
  });

  it("flat structure into csequence, error", () => {
    const issues = runProgram(lcl + `
  lv_result = lcl=>quote( ls_flat ).`);
    expect(issues[0]?.getMessage()).to.include("not compatible");
  });

  it("c, string, literals, template and CONV into csequence, d and a structure into clike, ok", () => {
    const issues = runProgram(lcl + `
  lv_result = lcl=>quote( lv_char ).
  lv_result = lcl=>quote( lv_string ).
  lv_result = lcl=>quote( 'abc' ).
  lv_result = lcl=>quote( \`abc\` ).
  lv_result = lcl=>quote( |{ lv_date }| ).
  lv_result = lcl=>quote( CONV string( lv_date ) ).
  lv_result = lcl=>like( lv_date ).
  lv_result = lcl=>like( lv_numc ).
  lv_result = lcl=>like( ls_flat ).`);
    expect(issues.map(i => i.getMessage())).to.deep.equal([]);
  });
});

describe("syntax.ts, INSERT table expression target", () => {
  const types = `
TYPES: BEGIN OF ty_group,
         rows TYPE STANDARD TABLE OF i WITH DEFAULT KEY,
       END OF ty_group.
DATA mt_groups TYPE STANDARD TABLE OF ty_group WITH DEFAULT KEY.
DATA lt_more TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
DATA lv_index TYPE i.
DATA lo_row TYPE i.`;

  it("INSERT INTO TABLE table expression, error", () => {
    const abap = types + `
INSERT lo_row INTO TABLE mt_groups[ 1 ]-rows.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal("INSERT, table expression not allowed in target");
  });

  it("INSERT INTO table expression INDEX, computed index, error", () => {
    const abap = types + `
INSERT lo_row INTO mt_groups[ lv_index + 1 ]-rows INDEX 1.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal("INSERT, table expression not allowed in target");
  });

  it("INSERT LINES OF INTO TABLE table expression, error", () => {
    const abap = types + `
INSERT LINES OF lt_more INTO TABLE mt_groups[ lv_index ]-rows.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal("INSERT, table expression not allowed in target");
  });

  it("INSERT INTO TABLE field symbol, ok", () => {
    const abap = types + `
FIELD-SYMBOLS <ls_group> LIKE LINE OF mt_groups.
ASSIGN mt_groups[ lv_index ] TO <ls_group>.
INSERT lo_row INTO TABLE <ls_group>-rows.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("INSERT with a table expression as source, ok", () => {
    const abap = types + `
INSERT lt_more[ 1 ] INTO TABLE lt_more.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });
});

describe("syntax.ts, CALL FUNCTION, TABLES parameter takes a standard table", () => {
  it("field symbol TYPE ANY TABLE, dynamic call, error", () => {
    const abap = `
DATA lv_fm TYPE c LENGTH 30 VALUE 'Z_FOO'.
DATA lr_rows TYPE REF TO data.
FIELD-SYMBOLS <rows> TYPE ANY TABLE.
CREATE DATA lr_rows TYPE STANDARD TABLE OF i.
ASSIGN lr_rows->* TO <rows>.
CALL FUNCTION lv_fm
  TABLES
    rows = <rows>.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal("\"<rows>\" is not a standard table, TABLES parameters take standard tables only");
  });

  it("sorted, hashed and INDEX TABLE, error", () => {
    const abap = `
DATA lt_sorted TYPE SORTED TABLE OF i WITH UNIQUE KEY table_line.
DATA lt_hashed TYPE HASHED TABLE OF i WITH UNIQUE KEY table_line.
FIELD-SYMBOLS <index> TYPE INDEX TABLE.
ASSIGN lt_sorted TO <index>.
CALL FUNCTION 'Z_FOO'
  TABLES
    a = lt_sorted
    b = lt_hashed
    c = <index>.`;
    const issues = runProgram(abap);
    expect(issues.map(i => i.getMessage())).to.deep.equal([
      "\"lt_sorted\" is not a standard table, TABLES parameters take standard tables only",
      "\"lt_hashed\" is not a standard table, TABLES parameters take standard tables only",
      "\"<index>\" is not a standard table, TABLES parameters take standard tables only"]);
  });

  it("standard table, STANDARD TABLE field symbol, ok", () => {
    const abap = `
DATA lt_rows TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
DATA lt_sorted TYPE SORTED TABLE OF i WITH UNIQUE KEY table_line.
FIELD-SYMBOLS <rows> TYPE STANDARD TABLE.
ASSIGN lt_rows TO <rows>.
CALL FUNCTION 'Z_FOO'
  EXPORTING
    sorted = lt_sorted
  TABLES
    a      = lt_rows
    b      = <rows>
  CHANGING
    c      = lt_sorted.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });
});

describe("syntax.ts, INSERT INTO TABLE compatibility", () => {
  it("INSERT character literal into table of c length 20, error", () => {
    const abap = `
TYPES tyc TYPE c LENGTH 20.
TYPES ty_devclass_tt TYPE STANDARD TABLE OF tyc WITH DEFAULT KEY .
DATA itab TYPE ty_devclass_tt.
INSERT 'HELLO' INTO TABLE itab.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal("Types not compatible");
  });
});

describe("syntax.ts, SELECT * into a target that does not match a deep database table", () => {
  const msg = "The types for the database table and work area (or internal table) \"lt_row\" are not compatible";
  const field = (name: string, inttype: string, datatype: string, leng: string) => `
    <DD03P>
     <TABNAME>ZDEEP</TABNAME>
     <FIELDNAME>${name}</FIELDNAME>
     <DDLANGUAGE>E</DDLANGUAGE>
     <ADMINFIELD>0</ADMINFIELD>
     <INTTYPE>${inttype}</INTTYPE>
     <DATATYPE>${datatype}</DATATYPE>
     ${leng}
    </DD03P>`;
  const tabl = (fields: string) => `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_TABL" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD02V>
    <TABNAME>ZDEEP</TABNAME>
    <DDLANGUAGE>E</DDLANGUAGE>
    <TABCLASS>TRANSP</TABCLASS>
    <DDTEXT>deep</DDTEXT>
    <CONTFLAG>A</CONTFLAG>
    <EXCLASS>1</EXCLASS>
   </DD02V>
   <DD03P_TABLE>${fields}
   </DD03P_TABLE>
  </asx:values>
 </asx:abap>
</abapGit>`;
  const key = field("ID", "C", "CHAR", "<KEYFLAG>X</KEYFLAG><INTLEN>000064</INTLEN><LENG>000032</LENG>");
  const deep = tabl(key + field("CONTENT", "g", "STRG", "<INTLEN>000008</INTLEN>"));
  const flat = tabl(key + field("NAME", "C", "CHAR", "<INTLEN>000020</INTLEN><LENG>000010</LENG>"));

  function run(abap: string, xml = deep) {
    return runMulti([
      {filename: "zdeep.tabl.xml", contents: xml},
      {filename: "zfoobar.prog.abap", contents: abap},
    ]).map(i => i.getMessage());
  }

  const plus = `
TYPES BEGIN OF ty_row.
INCLUDE TYPE zdeep.
TYPES selected TYPE abap_bool.
TYPES END OF ty_row.`;

  it("INTO TABLE, the line has a column more", () => {
    const issues = run(`${plus}
DATA lt_row TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY.
SELECT * FROM zdeep INTO TABLE @lt_row UP TO 5 ROWS.`);
    expect(issues).to.deep.equal([msg]);
  });

  it("APPENDING TABLE, in strict form with INTO after WHERE", () => {
    const issues = run(`${plus}
DATA lt_row TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY.
SELECT * FROM zdeep WHERE id = 'A' APPENDING TABLE @lt_row.`);
    expect(issues).to.deep.equal([msg]);
  });

  it("INTO a work area with a column less", () => {
    const issues = run(`
TYPES: BEGIN OF ty_row,
         id TYPE c LENGTH 32,
       END OF ty_row.
DATA lt_row TYPE ty_row.
SELECT SINGLE * FROM zdeep INTO @lt_row.`);
    expect(issues).to.deep.equal([msg]);
  });

  it("no error: CORRESPONDING FIELDS OF, the line type of the table, inline, a field list", () => {
    const issues = run(`${plus}
DATA lt_row TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY.
DATA lt_same TYPE STANDARD TABLE OF zdeep WITH DEFAULT KEY.
DATA ls_same TYPE zdeep.
SELECT * FROM zdeep INTO CORRESPONDING FIELDS OF TABLE @lt_row.
SELECT * FROM zdeep INTO TABLE @lt_same.
SELECT SINGLE * FROM zdeep INTO @ls_same.
SELECT * FROM zdeep INTO TABLE @DATA(lt_inline).
SELECT id, content FROM zdeep INTO TABLE @lt_same.`);
    expect(issues).to.deep.equal([]);
  });

  it("the client column has a void data element", () => {
    const client = `
    <DD03P>
     <TABNAME>ZDEEP</TABNAME>
     <FIELDNAME>MANDT</FIELDNAME>
     <KEYFLAG>X</KEYFLAG>
     <ROLLNAME>MANDT</ROLLNAME>
     <ADMINFIELD>0</ADMINFIELD>
     <NOTNULL>X</NOTNULL>
     <COMPTYPE>E</COMPTYPE>
    </DD03P>`;
    const xml = tabl(client + key + field("CONTENT", "g", "STRG", "<INTLEN>000008</INTLEN>"));
    const issues = run(`${plus}
DATA lt_row TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY.
DATA lt_same TYPE STANDARD TABLE OF zdeep WITH DEFAULT KEY.
SELECT * FROM zdeep INTO TABLE @lt_row.
SELECT * FROM zdeep INTO TABLE @lt_same.`, xml);
    expect(issues).to.deep.equal([msg]);
  });

  it("no error: INCLUDE TYPE ... AS a group name", () => {
    const issues = run(`
TYPES BEGIN OF ty_row.
INCLUDE TYPE zdeep AS db.
TYPES END OF ty_row.
DATA lt_row TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY.
SELECT * FROM zdeep INTO TABLE @lt_row.`);
    expect(issues).to.deep.equal([]);
  });

  it("no error: classic form without @, and a database table without a deep column", () => {
    const issues = run(`${plus}
DATA lt_row TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY.
SELECT * FROM zdeep INTO TABLE lt_row.`);
    expect(issues).to.deep.equal([]);
    const flatIssues = run(`
TYPES BEGIN OF ty_row.
INCLUDE TYPE zdeep.
TYPES selected TYPE abap_bool.
TYPES END OF ty_row.
DATA lt_row TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY.
SELECT * FROM zdeep INTO TABLE @lt_row.`, flat);
    expect(flatIssues).to.deep.equal([]);
  });
});

describe("syntax.ts, SELECT generic host field into inline", () => {
  it("field symbol TYPE any, no errors", () => {
    const abap = `
FORM foo.
  FIELD-SYMBOLS <fs> TYPE any.
  SELECT SINGLE @<fs> FROM t100 INTO @DATA(x).
  WRITE x.
ENDFORM.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("importing TYPE c, no errors", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS m IMPORTING iv TYPE c.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD m.
    SELECT SINGLE @iv FROM t100 INTO @DATA(x).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("importing TYPE simple, no errors", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS m IMPORTING iv TYPE simple.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD m.
    SELECT SINGLE @iv FROM t100 WHERE arbgb = 'X' INTO @DATA(x).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });
});

describe("syntax.ts, EVENTS parameters", () => {
  it("EVENTS, parameter passed by VALUE, ok", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    EVENTS message EXPORTING VALUE(iv_text) TYPE string.
    CLASS-EVENTS other EXPORTING VALUE(iv_text) TYPE string OPTIONAL VALUE(iv_num) TYPE i OPTIONAL.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("EVENTS, parameter not passed by VALUE, error", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    EVENTS message EXPORTING iv_text TYPE string.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal("Event parameter iv_text must be passed by VALUE");
  });

  it("EVENTS, second parameter not passed by VALUE, error", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    EVENTS message EXPORTING VALUE(iv_text) TYPE string iv_other TYPE i.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0]?.getMessage()).to.equal("Event parameter iv_other must be passed by VALUE");
  });

  it("EVENTS, parameter sender is implicitly declared, error", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    EVENTS clicked
      EXPORTING
        VALUE(sender) TYPE REF TO lcl.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0]?.getMessage()).to.equal("Event parameter sender is implicitly declared");
  });

  it("METHODS, parameter TYPE REF TO any, error", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS bar IMPORTING foo TYPE REF TO any.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD bar.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0]?.getMessage()).to.equal(`A generic type cannot be specified after "REF TO"`);
  });

  it("DATA TYPE REF TO any, error", () => {
    const abap = `DATA foo TYPE REF TO any.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0]?.getMessage()).to.equal(`A generic type cannot be specified after "REF TO"`);
  });

  it("DATA TYPE REF TO clike, error", () => {
    const abap = `DATA foo TYPE REF TO clike.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0]?.getMessage()).to.equal(`A generic type cannot be specified after "REF TO"`);
  });

  it("method implemented in super class, not redefined, error", () => {
    const abap = `
CLASS sup DEFINITION.
  PUBLIC SECTION.
    METHODS free.
ENDCLASS.
CLASS sup IMPLEMENTATION.
  METHOD free.
  ENDMETHOD.
ENDCLASS.

CLASS lcl DEFINITION INHERITING FROM sup.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD free.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0]?.getMessage()).to.include("use REDEFINITION");
  });

  it("RECEIVING, parameter name does not exist, error", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS describe RETURNING VALUE(p_descr_ref) TYPE i.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD describe.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  DATA lo_type TYPE i.
  lcl=>describe(
    RECEIVING
      type = lo_type ).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0]?.getMessage()).to.equal(`Method returning parameter "TYPE" does not exist`);
  });

  it("APPEND INITIAL LINE to ANY TABLE, error", () => {
    const abap = `
FIELD-SYMBOLS <lt_ranges> TYPE ANY TABLE.
FIELD-SYMBOLS <ls_group> TYPE any.
APPEND INITIAL LINE TO <lt_ranges> ASSIGNING <ls_group>.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0]?.getMessage()).to.include("index operations cannot be used");
  });

  it("APPEND INITIAL LINE to INDEX TABLE, ok", () => {
    const abap = `
FIELD-SYMBOLS <lt_ranges> TYPE INDEX TABLE.
FIELD-SYMBOLS <ls_group> TYPE any.
APPEND INITIAL LINE TO <lt_ranges> ASSIGNING <ls_group>.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(0);
  });

  it("numc passed to string importing parameter, not compatible", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS bar IMPORTING foo TYPE string.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD bar.
    DATA numc TYPE n LENGTH 4.
    bar( numc ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0]?.getMessage()).to.include("not compatible");
  });

  it("CORRESPONDING #( ) with generic table types, ok", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS prepare
      IMPORTING initial_data TYPE table
      CHANGING  initial_keys TYPE table.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD prepare.
    initial_keys = CORRESPONDING #( initial_data ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap, [], Release.v750);
    expect(issues.length).to.equal(0, issues.map(i => i.getMessage()).join(", "));
  });

  it("RECEIVING, parameter name ok", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS describe RETURNING VALUE(p_descr_ref) TYPE i.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD describe.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  DATA lo_type TYPE i.
  lcl=>describe(
    RECEIVING
      p_descr_ref = lo_type ).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(0);
  });

  it("INTERFACE EVENTS, parameter not passed by VALUE, error", () => {
    const abap = `
INTERFACE lif.
  EVENTS message EXPORTING iv_text TYPE string.
ENDINTERFACE.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal("Event parameter iv_text must be passed by VALUE");
  });

  it("inline declaration from text symbol, error", () => {
    const abap = `DATA(lv_open_url) = TEXT-dev.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(`"TEXT-DEV" has a generic type that cannot be used for declarations`);
  });

  it("inline FINAL declaration from text symbol, error", () => {
    const abap = `FINAL(lv_open_url) = TEXT-dev.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(`"TEXT-DEV" has a generic type that cannot be used for declarations`);
  });

  it("inline declaration from converted text symbol, ok", () => {
    const abap = `DATA(lv_open_url) = CONV string( TEXT-dev ).
DATA(lv_concat) = TEXT-dev && TEXT-abc.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(0);
  });

  it("assignment from text symbol, ok", () => {
    const abap = `DATA lv_open_url TYPE string.
lv_open_url = TEXT-dev.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(0);
  });

  it("string template, STYLE combined with other options, ok", () => {
    const abap = `DATA lv_f TYPE f VALUE '-1234.5'.
DATA lv_s TYPE string.
lv_s = |{ lv_f STYLE = ENGINEERING DECIMALS = 2 }|.
lv_s = |{ lv_f STYLE = ENGINEERING WIDTH = 15 ALIGN = RIGHT }|.
lv_s = |{ lv_f STYLE = SCIENTIFIC DECIMALS = 2 }|.
lv_s = |{ lv_f STYLE = SCIENTIFIC EXPONENT = 2 }|.
lv_s = |{ lv_f EXPONENT = 2 }|.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(0);
  });

  it("string template, STYLE with SIGN, error", () => {
    const abap = `DATA lv_f TYPE f VALUE '-1234.5'.
DATA lv_s TYPE string.
lv_s = |{ lv_f STYLE = ENGINEERING SIGN = RIGHT }|.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.include("STYLE cannot be combined with SIGN");
  });

  it("string template, EXPONENT with STYLE = ENGINEERING, error", () => {
    const abap = `DATA lv_f TYPE f VALUE '-1234.5'.
DATA lv_s TYPE string.
lv_s = |{ lv_f STYLE = ENGINEERING EXPONENT = 2 }|.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.include("EXPONENT can only be combined with STYLE = SCIENTIFIC");
  });

  it("string template, EXPONENT with STYLE = SIMPLE, error", () => {
    const abap = `DATA lv_f TYPE f VALUE '-1234.5'.
DATA lv_s TYPE string.
lv_s = |{ lv_f STYLE = SIMPLE EXPONENT = 2 }|.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.include("EXPONENT can only be combined with STYLE = SCIENTIFIC");
  });

  it("string template, EXPONENT on integer, error", () => {
    const abap = `DATA lv_i TYPE i.
DATA lv_s TYPE string.
lv_s = |{ lv_i EXPONENT = 2 }|.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.include("Cannot apply EXPONENT to this type");
  });

  it("string template, EXPONENT on decfloat34, ok", () => {
    const abap = `DATA lv_d TYPE decfloat34.
DATA lv_s TYPE string.
lv_s = |{ lv_d EXPONENT = 2 }|.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(0);
  });
});

describe("syntax.ts, ALIASES name already used by a component", () => {
  const intf = `INTERFACE lif_entity.
  METHODS get_foo.
  DATA mv TYPE i.
ENDINTERFACE.
`;

  it("error, interface, alias then method of the same name", () => {
    const abap = intf + `INTERFACE lif_request.
  INTERFACES lif_entity.
  ALIASES get_foo FOR lif_entity~get_foo.
  METHODS get_foo.
ENDINTERFACE.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.equal(`"get_foo" already defined, ALIASES`);
    expect(issues[0].getStart().getRow()).to.equal(8);
  });

  it("error, interface, method then alias of the same name", () => {
    const abap = intf + `INTERFACE lif_request.
  INTERFACES lif_entity.
  METHODS get_foo.
  ALIASES get_foo FOR lif_entity~get_foo.
ENDINTERFACE.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.equal(`"get_foo" already defined, ALIASES`);
    expect(issues[0].getStart().getRow()).to.equal(8);
  });

  it("error, class, alias then attribute of the same name", () => {
    const abap = intf + `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    INTERFACES lif_entity.
    ALIASES get_foo FOR lif_entity~get_foo.
    DATA get_foo TYPE i.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD lif_entity~get_foo.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.equal(`"get_foo" already defined, ALIASES`);
  });

  it("error, class, alias then type of the same name", () => {
    const abap = intf + `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    INTERFACES lif_entity.
    ALIASES get_foo FOR lif_entity~get_foo.
    TYPES get_foo TYPE i.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD lif_entity~get_foo.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.equal(`"get_foo" already defined, ALIASES`);
  });

  it("ok, aliases with their own names, for a method and an attribute", () => {
    const abap = intf + `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    INTERFACES lif_entity.
    ALIASES foo FOR lif_entity~get_foo.
    ALIASES mv FOR lif_entity~mv.
    METHODS get_foo.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD get_foo.
    mv = 2.
  ENDMETHOD.
  METHOD lif_entity~get_foo.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });
  const replaceNotCharLike: {name: string, abap: string}[] = [
    {name: "WITH integer, inline declaration", abap: `DATA lv_uri TYPE string.
lv_uri = '/repasdpulls/{pull_number}sdfds'.
DATA(pull_number) = 1.
REPLACE ALL OCCURRENCES OF '{pull_number}' IN lv_uri WITH pull_number.`},
    {name: "WITH integer literal", abap: `DATA lv_uri TYPE string.
REPLACE ALL OCCURRENCES OF 'a' IN lv_uri WITH 1.`},
    {name: "WITH xstring", abap: `DATA lv_uri TYPE string.
DATA lv_x TYPE xstring.
REPLACE ALL OCCURRENCES OF 'a' IN lv_uri WITH lv_x.`},
    {name: "pattern integer", abap: `DATA lv_uri TYPE string.
DATA lv_i TYPE i.
REPLACE ALL OCCURRENCES OF lv_i IN lv_uri WITH 'a'.`},
    {name: "IN integer", abap: `DATA lv_i TYPE i.
REPLACE ALL OCCURRENCES OF 'a' IN lv_i WITH 'b'.`},
    {name: "short form, WITH integer", abap: `DATA lv_uri TYPE string.
DATA lv_i TYPE i.
REPLACE 'a' WITH lv_i INTO lv_uri.`},
    {name: "SECTION, WITH integer", abap: `DATA lv_uri TYPE string.
DATA lv_i TYPE i.
REPLACE SECTION OFFSET 1 LENGTH 1 OF lv_uri WITH lv_i.`},
    {name: "BYTE MODE, WITH integer", abap: `DATA lv_x TYPE xstring.
DATA lv_i TYPE i.
REPLACE ALL OCCURRENCES OF lv_x IN lv_x WITH lv_i IN BYTE MODE.`},
    {name: "IN TABLE, row type integer", abap: `DATA lt_tab TYPE STANDARD TABLE OF i WITH EMPTY KEY.
REPLACE ALL OCCURRENCES OF 'a' IN TABLE lt_tab WITH 'b'.`},
  ];
  for (const t of replaceNotCharLike) {
    it("REPLACE, not character or byte like: " + t.name, () => {
      const issues = runProgram(t.abap);
      expect(issues.length).to.equals(1);
      expect(issues[0].getMessage()).to.contain("REPLACE");
    });
  }

  it("REPLACE, character like operands are fine", () => {
    const abap = `TYPES: BEGIN OF ty, a TYPE c LENGTH 2, b TYPE n LENGTH 2, END OF ty.
DATA ls TYPE ty.
DATA lv_uri TYPE string.
DATA lv_n TYPE n LENGTH 3.
DATA lv_d TYPE d.
DATA lv_c TYPE c LENGTH 3.
DATA lv_i TYPE i.
DATA lo_regex TYPE REF TO cl_abap_regex.
DATA lt_tab TYPE STANDARD TABLE OF string WITH EMPTY KEY.
DATA lv_x TYPE xstring.
DATA lv_y TYPE x LENGTH 2.
REPLACE ALL OCCURRENCES OF lv_n IN lv_uri WITH lv_d.
REPLACE FIRST OCCURRENCE OF 'a' IN lv_uri WITH lv_c.
REPLACE 'a' WITH lv_n INTO lv_uri.
REPLACE SECTION OFFSET 1 LENGTH 1 OF lv_uri WITH lv_c.
REPLACE ALL OCCURRENCES OF 'a' IN lv_uri WITH ls.
REPLACE ALL OCCURRENCES OF 'a' IN ls WITH 'b'.
REPLACE ALL OCCURRENCES OF REGEX lo_regex IN lv_uri WITH 'b'.
REPLACE ALL OCCURRENCES OF 'a' IN TABLE lt_tab WITH 'b'.
REPLACE ALL OCCURRENCES OF 'a' IN lv_uri WITH |{ 1 }|.
REPLACE ALL OCCURRENCES OF 'a' IN lv_uri WITH 'b' REPLACEMENT COUNT lv_i REPLACEMENT OFFSET lv_i.
REPLACE ALL OCCURRENCES OF lv_y IN lv_x WITH lv_y IN BYTE MODE.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });

  it("REPLACE IN TABLE, table range", () => {
    const abap = `DATA itab TYPE STANDARD TABLE OF string WITH EMPTY KEY.
DATA i TYPE i.
REPLACE ALL OCCURRENCES OF \`a\` IN TABLE itab FROM 1 TO 2 WITH \`b\`.
REPLACE ALL OCCURRENCES OF \`a\` IN TABLE itab FROM i + 1 OFFSET i TO lines( itab ) OFFSET 3 WITH \`b\`
  REPLACEMENT COUNT DATA(cnt) REPLACEMENT OFFSET DATA(off).
i = cnt + off.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("REPLACE IN TABLE, unknown variable in table range", () => {
    const abap = `DATA itab TYPE STANDARD TABLE OF string WITH EMPTY KEY.
REPLACE ALL OCCURRENCES OF \`a\` IN TABLE itab FROM 1 OFFSET notfound WITH \`b\`.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.contain("notfound");
  });

  it("REPLACE, REPLACEMENT COUNT, OFFSET and LENGTH, inline declarations", () => {
    const abap = `DATA s TYPE string VALUE \`banana\`.
DATA t TYPE string.
REPLACE ALL OCCURRENCES OF \`a\` IN s WITH \`o\`
  REPLACEMENT COUNT DATA(cnt) REPLACEMENT OFFSET DATA(off) REPLACEMENT LENGTH DATA(len).
t = |{ cnt } { off } { len }|.
REPLACE FIRST OCCURRENCE OF \`n\` IN s WITH \`m\` REPLACEMENT COUNT FINAL(c2).
t = c2.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("REPLACE, REPLACEMENT COUNT inline declaration is an integer", () => {
    const abap = `DATA s TYPE string.
DATA r TYPE REF TO i.
REPLACE ALL OCCURRENCES OF \`a\` IN s WITH \`o\` REPLACEMENT COUNT DATA(cnt).
r = REF #( cnt ).`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("REPLACE IN TABLE, REPLACEMENT LINE inline declaration", () => {
    const abap = `DATA lt_tab TYPE STANDARD TABLE OF string WITH EMPTY KEY.
REPLACE ALL OCCURRENCES OF \`a\` IN TABLE lt_tab WITH \`b\` REPLACEMENT LINE DATA(lin).
WRITE lin.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("REPLACE ALL OCCURRENCES, RESULTS inline declaration is a table", () => {
    const abap = `DATA s TYPE string.
REPLACE ALL OCCURRENCES OF \`a\` IN s WITH \`o\` RESULTS DATA(results).
LOOP AT results INTO DATA(result).
  WRITE result-offset.
  WRITE result-length.
  WRITE result-line.
ENDLOOP.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("REPLACE FIRST OCCURRENCE, RESULTS inline declaration is a structure", () => {
    const abap = `DATA s TYPE string.
REPLACE FIRST OCCURRENCE OF \`a\` IN s WITH \`o\` RESULTS DATA(result).
WRITE result-offset.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("REPLACE, REPLACEMENT COUNT target not declared", () => {
    const abap = `DATA s TYPE string.
REPLACE ALL OCCURRENCES OF \`a\` IN s WITH \`o\` REPLACEMENT COUNT cnt.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.include("cnt");
  });

  it("REPLACE IN BYTE MODE, CONCATENATE IN BYTE MODE, generic data and simple are known at runtime only", () => {
    const abap = `DATA lv_x TYPE xstring.
FIELD-SYMBOLS <data> TYPE data.
FIELD-SYMBOLS <simple> TYPE simple.
REPLACE ALL OCCURRENCES OF <simple> IN <data> WITH <data> IN BYTE MODE.
CONCATENATE <data> <simple> INTO lv_x IN BYTE MODE.
CONCATENATE lv_x lv_x INTO <data> IN BYTE MODE.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(0);
  });
});

describe("syntax.ts, arithmetic with a reference, #3234", () => {
  const ref = `DATA foo TYPE REF TO object.
DATA dref TYPE REF TO i.
DATA res TYPE i.
`;

  const errors: {name: string, code: string}[] = [
    {name: "inline declaration, foo - 1", code: `DATA(inl) = foo - 1.`},
    {name: "reference on the right, 1 + foo", code: `res = 1 + foo.`},
    {name: "data reference", code: `res = dref * 2.`},
    {name: "power", code: `res = dref ** 2.`},
    {name: "MOD", code: `res = foo MOD 2.`},
    {name: "DIV, in the middle", code: `res = 1 + foo DIV 2.`},
    {name: "parentheses", code: `res = 1 + ( foo ) + 2.`},
    {name: "sign", code: `res = - foo.`},
    {name: "in a comparison", code: `IF foo + 1 > 2.\nENDIF.`},
    {name: "functional method returning a reference", code: `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS get RETURNING VALUE(ref) TYPE REF TO lcl.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD get.
  ENDMETHOD.
ENDCLASS.
START-OF-SELECTION.
  res = lcl=>get( ) + 1.`},
    {name: "ADD source", code: `ADD foo TO res.`},
    {name: "ADD target", code: `ADD 1 TO foo.`},
    {name: "SUBTRACT", code: `SUBTRACT dref FROM res.`},
    {name: "MULTIPLY", code: `MULTIPLY foo BY 2.`},
    {name: "DIVIDE", code: `DIVIDE res BY dref.`},
  ];

  for (const e of errors) {
    it("error, " + e.name, () => {
      const issues = runProgram(ref + e.code);
      expect(issues.length).to.equals(1);
      expect(issues[0].getMessage()).to.contain("is a reference, it cannot be used in a calculation");
    });
  }

  it("ok, dereferenced", () => {
    const issues = runProgram(ref + `res = dref->* - 1.
res = 1 + dref->*.
res = - dref->*.
ADD dref->* TO res.`);
    expect(issues.length).to.equals(0);
  });

  it("ok, attribute of a referenced object", () => {
    const issues = runProgram(`CLASS lcl DEFINITION.
  PUBLIC SECTION.
    DATA attr TYPE i.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
ENDCLASS.
START-OF-SELECTION.
  DATA ref TYPE REF TO lcl.
  DATA res TYPE i.
  res = ref->attr + 1.
  res = 1 - ref->attr.`);
    expect(issues.length).to.equals(0);
  });
});

describe("syntax.ts, ADD, SUBTRACT, MULTIPLY and DIVIDE take data objects", () => {
  const prefix = `TYPES: BEGIN OF ty_struc,
         field TYPE i,
       END OF ty_struc.
DATA tab TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
DATA stab TYPE STANDARD TABLE OF ty_struc WITH DEFAULT KEY.
DATA i TYPE i.
`;

  const errors: {name: string, code: string}[] = [
    {name: "ADD source", code: `ADD tab[ 1 ] TO i.`},
    {name: "ADD source, component", code: `ADD stab[ 1 ]-field TO i.`},
    {name: "ADD target", code: `ADD 1 TO tab[ 1 ].`},
    {name: "SUBTRACT target", code: `SUBTRACT 1 FROM tab[ 1 ].`},
    {name: "MULTIPLY target", code: `MULTIPLY tab[ 1 ] BY 2.`},
    {name: "DIVIDE target, component", code: `DIVIDE stab[ 1 ]-field BY 2.`},
  ];

  for (const e of errors) {
    it("error, table expression, " + e.name, () => {
      const issues = runProgram(prefix + e.code);
      expect(issues.length).to.equals(1);
      expect(issues[0].getMessage()).to.contain("with table expression not possible");
    });
  }

  it("ok, data objects", () => {
    const issues = runProgram(prefix + `DATA c TYPE c LENGTH 4.
DATA s TYPE string.
DATA x TYPE x LENGTH 4.
DATA struc TYPE ty_struc.
DATA ref TYPE REF TO i.
FIELD-SYMBOLS <fs> TYPE i.
ADD 1 TO i.
ADD -1 TO i.
ADD '2' TO i.
ADD s TO i.
ADD x TO i.
ADD struc-field TO i.
ADD ref->* TO i.
ADD c+1(2) TO i.
ADD <fs> TO i.
ADD sy-tabix TO i.
SUBTRACT c(2) FROM i.
MULTIPLY i BY struc-field.
DIVIDE i BY ref->*.`);
    expect(issues.length).to.equals(0);
  });
});

describe("syntax.ts, internal table with a deep line into one with another fragment view", () => {
  const types = `
TYPES: BEGIN OF ty_head,
         id      TYPE c LENGTH 10,
         content TYPE string,
         note    TYPE c LENGTH 5,
       END OF ty_head.
TYPES ty_t_head TYPE STANDARD TABLE OF ty_head WITH EMPTY KEY.
TYPES BEGIN OF ty_row.
INCLUDE TYPE ty_head.
TYPES selkz  TYPE abap_bool.
TYPES active TYPE c LENGTH 1.
TYPES END OF ty_row.
TYPES ty_t_row TYPE STANDARD TABLE OF ty_row WITH EMPTY KEY.`;

  it("functional method returning the deep table, the target line has two columns more", () => {
    const abap = `${types}
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS heads RETURNING VALUE(result) TYPE ty_t_head.
    CLASS-METHODS rows RETURNING VALUE(result) TYPE ty_t_row.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD heads.
  ENDMETHOD.
  METHOD rows.
    result = heads( ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues.map(i => i.getMessage())).to.deep.equal([
      "The result type of the functional method cannot be converted into the type of RESULT"]);
  });

  it("static functional call of another class", () => {
    const abap = `${types}
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS heads RETURNING VALUE(result) TYPE ty_t_head.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD heads.
  ENDMETHOD.
ENDCLASS.
DATA lt_row TYPE ty_t_row.
START-OF-SELECTION.
  lt_row = lcl=>heads( ).`;
    const issues = runProgram(abap);
    expect(issues.map(i => i.getMessage())).to.deep.equal([
      "The result type of the functional method cannot be converted into the type of LT_ROW"]);
  });

  it("plain assignment, both directions", () => {
    const abap = `${types}
DATA lt_head TYPE ty_t_head.
DATA lt_row TYPE ty_t_row.
lt_row = lt_head.
lt_head = lt_row.`;
    const issues = runProgram(abap);
    expect(issues.map(i => i.getMessage())).to.deep.equal([
      "\"LT_HEAD\" and \"LT_ROW\" are not mutually convertible",
      "\"LT_ROW\" and \"LT_HEAD\" are not mutually convertible"]);
  });

  it("the other direction alone", () => {
    const abap = `${types}
DATA lt_head TYPE ty_t_head.
DATA lt_row TYPE ty_t_row.
lt_head = lt_row.`;
    const issues = runProgram(abap);
    expect(issues.map(i => i.getMessage())).to.deep.equal([
      "\"LT_ROW\" and \"LT_HEAD\" are not mutually convertible"]);
  });

  it("flat lines convert by fragments, a longer target line is fine", () => {
    const abap = `
TYPES: BEGIN OF ty_head,
         id   TYPE c LENGTH 10,
         note TYPE c LENGTH 5,
       END OF ty_head.
TYPES ty_t_head TYPE STANDARD TABLE OF ty_head WITH EMPTY KEY.
TYPES BEGIN OF ty_row.
INCLUDE TYPE ty_head.
TYPES selkz TYPE abap_bool.
TYPES END OF ty_row.
TYPES ty_t_row TYPE STANDARD TABLE OF ty_row WITH EMPTY KEY.
DATA lt_head TYPE ty_t_head.
DATA lt_row TYPE ty_t_row.
lt_row = lt_head.`;
    const issues = runProgram(abap);
    expect(issues.map(i => i.getMessage())).to.deep.equal([]);
  });

  it("deep lines with the same fragment view, other names and split text fields, are fine", () => {
    const abap = `${types}
TYPES: BEGIN OF ty_other,
         key1 TYPE c LENGTH 4,
         key2 TYPE c LENGTH 6,
         text TYPE string,
         memo TYPE c LENGTH 5,
       END OF ty_other.
DATA lt_head TYPE ty_t_head.
DATA lt_other TYPE STANDARD TABLE OF ty_other WITH EMPTY KEY.
DATA lt_same TYPE ty_t_head.
lt_other = lt_head.
lt_same = lt_head.
DATA(lt_inline) = lt_head.
lt_inline = lt_same.`;
    const issues = runProgram(abap);
    expect(issues.map(i => i.getMessage())).to.deep.equal([]);
  });

  it("a database table with a string column, included with two columns more", () => {
    const tabl = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_TABL" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD02V>
    <TABNAME>ZHEAD</TABNAME>
    <DDLANGUAGE>E</DDLANGUAGE>
    <TABCLASS>TRANSP</TABCLASS>
    <DDTEXT>head</DDTEXT>
    <CONTFLAG>A</CONTFLAG>
    <EXCLASS>1</EXCLASS>
   </DD02V>
   <DD03P_TABLE>
    <DD03P>
     <TABNAME>ZHEAD</TABNAME>
     <FIELDNAME>ID</FIELDNAME>
     <DDLANGUAGE>E</DDLANGUAGE>
     <KEYFLAG>X</KEYFLAG>
     <ADMINFIELD>0</ADMINFIELD>
     <INTTYPE>C</INTTYPE>
     <INTLEN>000064</INTLEN>
     <DATATYPE>CHAR</DATATYPE>
     <LENG>000032</LENG>
    </DD03P>
    <DD03P>
     <TABNAME>ZHEAD</TABNAME>
     <FIELDNAME>CONTENT</FIELDNAME>
     <DDLANGUAGE>E</DDLANGUAGE>
     <ADMINFIELD>0</ADMINFIELD>
     <INTTYPE>g</INTTYPE>
     <INTLEN>000008</INTLEN>
     <DATATYPE>STRG</DATATYPE>
    </DD03P>
   </DD03P_TABLE>
  </asx:values>
 </asx:abap>
</abapGit>`;
    const abap = `
TYPES ty_t_head TYPE STANDARD TABLE OF zhead WITH EMPTY KEY.
TYPES BEGIN OF ty_row.
INCLUDE TYPE zhead.
TYPES selkz  TYPE abap_bool.
TYPES active TYPE c LENGTH 1.
TYPES END OF ty_row.
TYPES ty_t_row TYPE STANDARD TABLE OF ty_row WITH EMPTY KEY.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS heads RETURNING VALUE(result) TYPE ty_t_head.
    CLASS-METHODS rows IMPORTING it_head TYPE ty_t_head RETURNING VALUE(result) TYPE ty_t_row.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD heads.
  ENDMETHOD.
  METHOD rows.
    result = heads( ).
    result = it_head.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runMulti([
      {filename: "zhead.tabl.xml", contents: tabl},
      {filename: "zfoobar.prog.abap", contents: abap},
    ]);
    expect(issues.map(i => i.getMessage())).to.deep.equal([
      "The result type of the functional method cannot be converted into the type of RESULT",
      "\"IT_HEAD\" and \"RESULT\" are not mutually convertible"]);
  });
});

describe("syntax.ts, result of a functional method passed to a parameter, #3585", () => {
  const types: {[name: string]: string} = {
    c2: "c LENGTH 2", c4: "c LENGTH 4", c10: "c LENGTH 10", n2: "n LENGTH 2", n4: "n LENGTH 4",
    x2: "x LENGTH 2", x4: "x LENGTH 4", i: "i", int8: "int8", p: "p LENGTH 8 DECIMALS 2",
    p3: "p LENGTH 8 DECIMALS 3", f: "f", df: "decfloat34", df16: "decfloat16", d: "d", t: "t", str: "string",
    xstr: "xstring", utc: "utclong",
    gc: "c", gn: "n", gx: "x", gp: "p", num: "numeric", cs: "csequence", xs: "xsequence", cl: "clike",
    simple: "simple", any: "any"};

  function build(call: string): string {
    let def = "";
    let impl = "";
    for (const name of Object.keys(types)) {
      let type = types[name];
      if (["gc", "gn", "gx", "gp", "num", "cs", "xs", "cl", "simple", "any"].includes(name) === false) {
        def += `    TYPES ty_${name} TYPE ${type}.\n`;
        type = "ty_" + name;
        def += `    METHODS r_${name} RETURNING VALUE(r) TYPE ${type}.\n`;
        impl += `  METHOD r_${name}.\n  ENDMETHOD.\n`;
      }
      def += `    METHODS i_${name} IMPORTING foo TYPE ${type}.\n`;
      impl += `  METHOD i_${name}.\n  ENDMETHOD.\n`;
    }
    return `CLASS lcl DEFINITION.
  PUBLIC SECTION.
${def}    METHODS i_val IMPORTING VALUE(foo) TYPE ty_c4.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD i_val.
  ENDMETHOD.
${impl}ENDCLASS.
START-OF-SELECTION.
  DATA lo TYPE REF TO lcl.
  ${call}`;
  }

  const errors = [
    "lo->i_c4( lo->r_str( ) ).",
    "lo->i_c4( foo = lo->r_str( ) ).",
    "lo->i_c4( EXPORTING foo = lo->r_str( ) ).",
    "lo->i_val( lo->r_str( ) ).",
    "lo->i_c4( lo->r_c10( ) ).",
    "lo->i_c4( lo->r_i( ) ).",
    "lo->i_c4( lo->r_n4( ) ).",
    "lo->i_c4( lo->r_x2( ) ).",
    "lo->i_n4( lo->r_c4( ) ).",
    "lo->i_n4( lo->r_str( ) ).",
    "lo->i_x2( lo->r_c4( ) ).",
    "lo->i_x4( lo->r_xstr( ) ).",
    "lo->i_i( lo->r_str( ) ).",
    "lo->i_i( lo->r_c4( ) ).",
    "lo->i_i( lo->r_n4( ) ).",
    "lo->i_i( lo->r_d( ) ).",
    "lo->i_str( lo->r_i( ) ).",
    "lo->i_str( lo->r_n4( ) ).",
    "lo->i_str( lo->r_d( ) ).",
    "lo->i_str( lo->r_xstr( ) ).",
    "lo->i_xstr( lo->r_str( ) ).",
    "lo->i_d( lo->r_c4( ) ).",
    "lo->i_d( lo->r_t( ) ).",
    "lo->i_d( lo->r_i( ) ).",
    "lo->i_d( lo->r_str( ) ).",
    "lo->i_gc( lo->r_str( ) ).",
    "lo->i_gc( lo->r_n4( ) ).",
    "lo->i_gn( lo->r_c4( ) ).",
    "lo->i_gn( lo->r_str( ) ).",
    "lo->i_gx( lo->r_xstr( ) ).",
    "lo->i_gp( lo->r_c4( ) ).",
    "lo->i_num( lo->r_str( ) ).",
    "lo->i_num( lo->r_n4( ) ).",
    "lo->i_num( lo->r_d( ) ).",
    "lo->i_cs( lo->r_n4( ) ).",
    "lo->i_cs( lo->r_d( ) ).",
    "lo->i_cs( lo->r_xstr( ) ).",
    "lo->i_xs( lo->r_c4( ) ).",
    "lo->i_xs( lo->r_str( ) ).",
    "lo->i_cl( lo->r_i( ) ).",
    "lo->i_cl( lo->r_x2( ) ).",
    "lo->i_cl( lo->r_f( ) ).",
    "lo->i_cl( lo->r_xstr( ) ).",
    "lo->i_str( lo->r_t( ) ).",
    "lo->i_cs( lo->r_x2( ) ).",
    "lo->i_i( lo->r_xstr( ) ).",
    "lo->i_gc( lo->r_d( ) ).",
    "lo->i_gx( lo->r_i( ) ).",
    "lo->i_x2( lo->r_n4( ) ).",
    "lo->i_xstr( lo->r_i( ) ).",
    "lo->i_xs( lo->r_d( ) ).",
    "lo->i_utc( lo->r_str( ) ).",
    "lo->i_utc( lo->r_c4( ) ).",
    "lo->i_utc( lo->r_i( ) ).",
    "lo->i_utc( lo->r_d( ) ).",
    "lo->i_str( lo->r_utc( ) ).",
    "lo->i_c4( lo->r_utc( ) ).",
    "lo->i_i( lo->r_utc( ) ).",
    "lo->i_cl( lo->r_utc( ) ).",
    "lo->i_cs( lo->r_utc( ) ).",
    "lo->i_num( lo->r_utc( ) ).",
  ];

  for (const call of errors) {
    it("error, " + call, () => {
      const issues = runProgram(build(call));
      expect(issues.length).to.equals(1);
      expect(issues[0].getMessage()).to.contain("Method parameter type not compatible");
    });
  }

  const ok = [
    "lo->i_c4( lo->r_c2( ) ).",
    "lo->i_c4( lo->r_c4( ) ).",
    "lo->i_n4( lo->r_n2( ) ).",
    "lo->i_x4( lo->r_x2( ) ).",
    "lo->i_str( lo->r_c10( ) ).",
    "lo->i_str( lo->r_str( ) ).",
    "lo->i_xstr( lo->r_x2( ) ).",
    "lo->i_int8( lo->r_i( ) ).",
    "lo->i_i( lo->r_int8( ) ).",
    "lo->i_i( lo->r_p( ) ).",
    "lo->i_i( lo->r_f( ) ).",
    "lo->i_p( lo->r_i( ) ).",
    "lo->i_p3( lo->r_p( ) ).",
    "lo->i_f( lo->r_i( ) ).",
    "lo->i_df( lo->r_f( ) ).",
    "lo->i_p( lo->r_df( ) ).",
    "lo->i_d( lo->r_d( ) ).",
    "lo->i_t( lo->r_t( ) ).",
    "lo->i_gc( lo->r_c4( ) ).",
    "lo->i_gn( lo->r_n4( ) ).",
    "lo->i_gx( lo->r_x2( ) ).",
    "lo->i_gp( lo->r_i( ) ).",
    "lo->i_gp( lo->r_f( ) ).",
    "lo->i_num( lo->r_i( ) ).",
    "lo->i_cs( lo->r_str( ) ).",
    "lo->i_cs( lo->r_c4( ) ).",
    "lo->i_xs( lo->r_x2( ) ).",
    "lo->i_cl( lo->r_str( ) ).",
    "lo->i_cl( lo->r_n4( ) ).",
    "lo->i_simple( lo->r_str( ) ).",
    "lo->i_any( lo->r_str( ) ).",
    "lo->i_cl( lo->r_d( ) ).",
    "lo->i_cl( lo->r_t( ) ).",
    "lo->i_xs( lo->r_xstr( ) ).",
    "lo->i_p( lo->r_df16( ) ).",
    "lo->i_df16( lo->r_i( ) ).",
    "lo->i_utc( lo->r_utc( ) ).",
    "lo->i_simple( lo->r_utc( ) ).",
    "lo->i_c4( |abc| ).",
    "lo->i_c4( `ab` && `cd` ).",
    "lo->i_c4( to_upper( `ab` ) ).",
  ];

  for (const call of ok) {
    it("ok, " + call, () => {
      const issues = runProgram(build(call));
      expect(issues.length).to.equals(0);
    });
  }

  it("error, the example from the issue", () => {
    const issues = runProgram(`CLASS lcl DEFINITION.
  PUBLIC SECTION.
    TYPES ty_val TYPE c LENGTH 4.
    METHODS ret RETURNING VALUE(sdf) TYPE string.
    METHODS imp IMPORTING foo TYPE ty_val.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD ret.
  ENDMETHOD.
  METHOD imp.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  DATA lo TYPE REF TO lcl.
  lo->imp( lo->ret( ) ).`);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.contain("Method parameter type not compatible");
  });
});

describe("syntax.ts, component of a functional method result passed to a parameter", () => {
  function build(call: string): string {
    return `REPORT zraising_repro.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    TYPES: BEGIN OF ty_s,
             screen TYPE n LENGTH 4,
             text   TYPE c LENGTH 4,
           END OF ty_s.
    TYPES ty TYPE c LENGTH 4.
    TYPES ty_n TYPE n LENGTH 4.
    METHODS target IMPORTING dynnr TYPE ty.
    METHODS target_n IMPORTING dynnr TYPE ty_n.
    METHODS get RETURNING VALUE(rs) TYPE ty_s.
    METHODS run.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD target.
  ENDMETHOD.
  METHOD target_n.
  ENDMETHOD.
  METHOD get.
  ENDMETHOD.
  METHOD run.
    DATA ls TYPE ty_s.
    ${call}
  ENDMETHOD.
ENDCLASS.`;
  }

  const errors = [
    "target( get( )-screen ).",
    "target( dynnr = get( )-screen ).",
    "target_n( get( )-text ).",
    "target( ls-screen ).",
  ];
  for (const call of errors) {
    it("error, " + call, () => {
      const issues = runProgram(build(call));
      expect(issues.length).to.equals(1);
      expect(issues[0].getMessage()).to.contain("Method parameter type not compatible");
    });
  }

  const ok = [
    "target( get( )-text ).",
    "target_n( get( )-screen ).",
    "target( ls-text ).",
  ];
  for (const call of ok) {
    it("ok, " + call, () => {
      const issues = runProgram(build(call));
      expect(issues.length).to.equals(0);
    });
  }
});

describe("syntax.ts, FORM parameter TYPE SORTED TABLE OF", () => {
  it("ok, OF and the type name are two more untyped parameters", () => {
    const issues = runProgram(`REPORT zraising_repro.

FORM show USING it_sorted TYPE SORTED TABLE of ty_order.
  CLEAR of.
  CLEAR ty_order.
ENDFORM.`);
    expect(issues.length).to.equals(0);
  });

  it("ok, the name after OF is a parameter, also when it is a built-in type", () => {
    const issues = runProgram(`REPORT zraising_repro.

FORM show USING it_sorted TYPE SORTED TABLE of i.
  DATA lv_int TYPE i.
  READ TABLE it_sorted INDEX 1 INTO lv_int.
  lv_int = i.
ENDFORM.`);
    expect(issues.length).to.equals(0);
  });
});

describe("syntax.ts, actual parameter compatible with a fully typed formal parameter, #4676", () => {
  function build(call: string): string {
    return `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    TYPES: BEGIN OF ty_s1, a TYPE c LENGTH 4, b TYPE i, END OF ty_s1.
    TYPES: BEGIN OF ty_s2, x TYPE c LENGTH 4, y TYPE i, END OF ty_s2.
    TYPES: BEGIN OF ty_s3, x TYPE c LENGTH 8, END OF ty_s3.
    TYPES ty_t1 TYPE STANDARD TABLE OF ty_s1 WITH DEFAULT KEY.
    TYPES ty_t3 TYPE SORTED TABLE OF ty_s1 WITH UNIQUE KEY a.
    TYPES ty_th TYPE HASHED TABLE OF ty_s1 WITH UNIQUE KEY a.
    TYPES ty_rs1 TYPE REF TO ty_s1.
    TYPES ty_ri TYPE REF TO i.
    METHODS imp_s3 IMPORTING foo TYPE ty_s3.
    METHODS imp_t1 IMPORTING foo TYPE ty_t1.
    METHODS imp_t3 IMPORTING foo TYPE ty_t3.
    METHODS imp_std IMPORTING foo TYPE STANDARD TABLE.
    METHODS imp_srt IMPORTING foo TYPE SORTED TABLE.
    METHODS imp_hsh IMPORTING foo TYPE HASHED TABLE.
    METHODS imp_idx IMPORTING foo TYPE INDEX TABLE.
    METHODS imp_any IMPORTING foo TYPE ANY TABLE.
    METHODS imp_rs1 IMPORTING foo TYPE ty_rs1.
    METHODS imp_ri IMPORTING foo TYPE ty_ri.
    METHODS imp_rd IMPORTING foo TYPE REF TO data.
    METHODS exp_rd EXPORTING foo TYPE REF TO data.
    METHODS exp_t3 EXPORTING foo TYPE ty_t3.
    METHODS chg_rd CHANGING foo TYPE REF TO data.
    METHODS chg_rs1 CHANGING foo TYPE ty_rs1.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD imp_s3. ENDMETHOD.
  METHOD imp_t1. ENDMETHOD.
  METHOD imp_t3. ENDMETHOD.
  METHOD imp_std. ENDMETHOD.
  METHOD imp_srt. ENDMETHOD.
  METHOD imp_hsh. ENDMETHOD.
  METHOD imp_idx. ENDMETHOD.
  METHOD imp_any. ENDMETHOD.
  METHOD imp_rs1. ENDMETHOD.
  METHOD imp_ri. ENDMETHOD.
  METHOD imp_rd. ENDMETHOD.
  METHOD exp_rd. ENDMETHOD.
  METHOD exp_t3. ENDMETHOD.
  METHOD chg_rd. ENDMETHOD.
  METHOD chg_rs1. ENDMETHOD.
ENDCLASS.
FORM f_s3 USING foo TYPE lcl=>ty_s3.
ENDFORM.
FORM f_rs1 USING foo TYPE lcl=>ty_rs1.
ENDFORM.
FORM f_t1 USING foo TYPE lcl=>ty_t1.
ENDFORM.
START-OF-SELECTION.
  DATA lo TYPE REF TO lcl.
  DATA c8 TYPE c LENGTH 8.
  DATA c4 TYPE c LENGTH 4.
  DATA str TYPE string.
  DATA n8 TYPE n LENGTH 8.
  DATA t1 TYPE lcl=>ty_t1.
  DATA t3 TYPE lcl=>ty_t3.
  DATA th TYPE lcl=>ty_th.
  DATA rdata TYPE REF TO data.
  DATA rstr TYPE REF TO string.
  DATA rs1 TYPE REF TO lcl=>ty_s1.
  DATA rs2 TYPE REF TO lcl=>ty_s2.
  DATA rc4 LIKE REF TO c4.
  DATA ri TYPE REF TO i.
  CONSTANTS cc8 TYPE c LENGTH 8 VALUE 'abc'.
  ${call}`;
  }

  const errors = [
    "lo->imp_s3( c8 ).",
    "lo->imp_s3( c4 ).",
    "lo->imp_s3( str ).",
    "lo->imp_s3( n8 ).",
    "lo->imp_s3( cc8 ).",
    "lo->imp_s3( 'abcdefgh' ).",
    "lo->imp_s3( `abc` ).",
    "lo->imp_t1( t3 ).",
    "lo->imp_t1( th ).",
    "lo->imp_t3( t1 ).",
    "lo->imp_t3( th ).",
    "lo->imp_std( t3 ).",
    "lo->imp_std( th ).",
    "lo->imp_srt( t1 ).",
    "lo->imp_srt( th ).",
    "lo->imp_hsh( t1 ).",
    "lo->imp_hsh( t3 ).",
    "lo->imp_idx( th ).",
    "lo->imp_rs1( rdata ).",
    "lo->imp_rs1( rs2 ).",
    "lo->imp_ri( rstr ).",
    "lo->imp_ri( rc4 ).",
    "lo->exp_rd( IMPORTING foo = rs1 ).",
    "lo->exp_t3( IMPORTING foo = t1 ).",
    "lo->chg_rd( CHANGING foo = rs1 ).",
    "lo->chg_rs1( CHANGING foo = rdata ).",
    "PERFORM f_s3 USING c8.",
    "PERFORM f_rs1 USING rdata.",
    "PERFORM f_t1 USING t3.",
  ];
  for (const call of errors) {
    it("error: " + call, () => {
      const issues = runProgram(build(call));
      expect(issues.length).to.equals(1, call);
    });
  }

  const ok = [
    "lo->imp_std( t1 ).",
    "lo->imp_srt( t3 ).",
    "lo->imp_hsh( th ).",
    "lo->imp_idx( t1 ).",
    "lo->imp_idx( t3 ).",
    "lo->imp_any( th ).",
    "lo->imp_rs1( rs1 ).",
    "lo->imp_ri( ri ).",
    "lo->imp_rd( rs1 ).",
    "lo->imp_rd( rdata ).",
    "lo->exp_rd( IMPORTING foo = rdata ).",
  ];
  for (const call of ok) {
    it("ok: " + call, () => {
      const issues = runProgram(build(call));
      expect(issues.map(i => i.getMessage())).to.deep.equal([], call);
    });
  }
});

describe("syntax.ts, arithmetic expression compared with a non-numeric operand, #2067", () => {
  const prefix = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS str RETURNING VALUE(r) TYPE string.
    CLASS-METHODS num RETURNING VALUE(r) TYPE i.
    CLASS-METHODS run IMPORTING cl TYPE clike cs TYPE csequence xs TYPE xsequence sp TYPE simple nu TYPE numeric.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD str.
  ENDMETHOD.
  METHOD num.
  ENDMETHOD.
  METHOD run.
    TYPES: BEGIN OF ty, a TYPE c LENGTH 1, END OF ty.
    DATA lv_i TYPE i.
    DATA lv_p TYPE p LENGTH 8 DECIMALS 2.
    DATA lv_f TYPE f.
    DATA lv_8 TYPE int8.
    DATA lv_df TYPE decfloat34.
    DATA lv_c TYPE c LENGTH 5.
    DATA lv_s TYPE string.
    DATA lv_n TYPE n LENGTH 5.
    DATA lv_d TYPE d.
    DATA lv_t TYPE t.
    DATA lv_x TYPE x LENGTH 4.
    DATA lv_xs TYPE xstring.
    DATA ls TYPE ty.
    CONSTANTS lc_c TYPE c LENGTH 1 VALUE '1'.
    FIELD-SYMBOLS <any> TYPE any.
    FIELD-SYMBOLS <c> TYPE c.`;
  const suffix = `
  ENDMETHOD.
ENDCLASS.`;

  const errors: {name: string, code: string}[] = [
    {name: "string, from the issue", code: `IF lv_i * 2 > lv_s. ENDIF.`},
    {name: "xstring, from the issue", code: `IF lv_xs = lv_xs + 1. ENDIF.`},
    {name: "c", code: `IF lv_c = lv_i + 1. ENDIF.`},
    {name: "n", code: `IF lv_n = lv_i + 1. ENDIF.`},
    {name: "d", code: `IF lv_d = lv_i + 1. ENDIF.`},
    {name: "t", code: `IF lv_t = lv_i + 1. ENDIF.`},
    {name: "x", code: `IF lv_x = lv_i + 1. ENDIF.`},
    {name: "text literal", code: `IF '5' = lv_i + 1. ENDIF.`},
    {name: "string literal", code: `IF \`5\` = lv_i + 1. ENDIF.`},
    {name: "constant", code: `IF lc_c = lv_i + 1. ENDIF.`},
    {name: "field symbol TYPE c", code: `IF <c> = lv_i + 1. ENDIF.`},
    {name: "clike", code: `IF cl = lv_i + 1. ENDIF.`},
    {name: "csequence", code: `IF cs = lv_i + 1. ENDIF.`},
    {name: "xsequence", code: `IF xs = lv_i + 1. ENDIF.`},
    {name: "structure", code: `IF ls = lv_i + 1. ENDIF.`},
    {name: "structure component", code: `IF ls-a = lv_i + 1. ENDIF.`},
    {name: "offset and length", code: `IF lv_c+1(2) = lv_i + 1. ENDIF.`},
    {name: "method result", code: `IF lcl=>str( ) = lv_i + 1. ENDIF.`},
    {name: "CONV string", code: `IF CONV string( lv_i ) = lv_i + 1. ENDIF.`},
    {name: "arithmetic on the left", code: `IF lv_i + 1 <> lv_c. ENDIF.`},
    {name: "power", code: `IF lv_c = 2 ** lv_i. ENDIF.`},
    {name: "MOD", code: `IF lv_c = lv_i MOD 2. ENDIF.`},
    {name: "unary minus", code: `IF lv_c = - lv_i. ENDIF.`},
    {name: "unary minus, integer", code: `IF lv_c = - 1. ENDIF.`},
    {name: "unary plus", code: `IF + lv_i = lv_c. ENDIF.`},
    {name: "in parentheses", code: `IF lv_c = ( lv_i + 1 ). ENDIF.`},
    {name: "parentheses as operand", code: `IF lv_c = lv_i * ( 2 ). ENDIF.`},
    {name: "built-in function as operand", code: `IF lv_c = strlen( lv_c ) + 1. ENDIF.`},
    {name: "method call as operand", code: `IF lv_c = lcl=>num( ) + 1. ENDIF.`},
    {name: "CONV as operand", code: `IF lv_c = CONV i( lv_c ) + 1. ENDIF.`},
    {name: "BETWEEN, arithmetic first", code: `IF lv_i + 1 BETWEEN lv_c AND 5. ENDIF.`},
    {name: "BETWEEN, arithmetic lower bound", code: `IF lv_c BETWEEN lv_i + 1 AND 5. ENDIF.`},
    {name: "BETWEEN, arithmetic upper bound", code: `IF lv_c BETWEEN 1 AND lv_i + 1. ENDIF.`},
    {name: "xsdbool", code: `DATA(lv_b) = xsdbool( lv_c = lv_i + 1 ).`},
    {name: "WHILE", code: `WHILE lv_c = lv_i + 1. ENDWHILE.`},
  ];

  for (const e of errors) {
    it("error, " + e.name, () => {
      const issues = runProgram(prefix + "\n    " + e.code + suffix);
      expect(issues[0]?.getMessage()).to.include("Arithmetic expression cannot be compared with non-numeric operand");
    });
  }

  const okay: {name: string, code: string}[] = [
    {name: "plus in front, from the issue", code: `IF + lv_xs = lv_xs + 1. ENDIF.`},
    {name: "plus in front, string", code: `IF lv_i * 2 > + lv_s. ENDIF.`},
    {name: "i", code: `IF lv_i = lv_i + 1. ENDIF.`},
    {name: "p", code: `IF lv_p = lv_i + 1. ENDIF.`},
    {name: "f", code: `IF lv_f = lv_i + 1. ENDIF.`},
    {name: "int8", code: `IF lv_8 = lv_i + 1. ENDIF.`},
    {name: "decfloat34", code: `IF lv_df = lv_i + 1. ENDIF.`},
    {name: "integer literal", code: `IF 5 = lv_i + 1. ENDIF.`},
    {name: "negative integer literal", code: `IF lv_c = -1. ENDIF.`},
    {name: "field symbol TYPE any", code: `IF <any> = lv_i + 1. ENDIF.`},
    {name: "simple", code: `IF sp = lv_i + 1. ENDIF.`},
    {name: "numeric", code: `IF nu = lv_i + 1. ENDIF.`},
    {name: "arithmetic on both sides", code: `IF lv_c + 1 = lv_i + 1. ENDIF.`},
    {name: "character operand inside the arithmetic expression", code: `IF lv_i = lv_c + 1. ENDIF.`},
    {name: "single operand in parentheses", code: `IF lv_c = ( lv_i ). ENDIF.`},
    {name: "built-in function alone", code: `IF lv_c = abs( lv_i ). ENDIF.`},
    {name: "method call alone", code: `IF lv_c = lcl=>num( ). ENDIF.`},
    {name: "concatenation", code: `IF lv_c = lv_c && 'a'. ENDIF.`},
    {name: "bit expression", code: `IF lv_xs = lv_xs BIT-AND lv_xs. ENDIF.`},
    {name: "BIT-NOT", code: `IF lv_xs = BIT-NOT lv_xs. ENDIF.`},
  ];

  for (const o of okay) {
    it("okay, " + o.name, () => {
      const issues = runProgram(prefix + "\n    " + o.code + suffix);
      expect(issues.length).to.equal(0, issues.map(i => i.getMessage()).join(", "));
    });
  }
});

describe("syntax.ts, => with a data object, #3561", () => {
  const lcl = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS inst.
    CLASS-METHODS stat.
    CLASS-DATA sattr TYPE i.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD inst.
  ENDMETHOD.
  METHOD stat.
  ENDMETHOD.
ENDCLASS.
START-OF-SELECTION.
`;
  const message = (name: string) => `"${name}" is not a class or interface, => cannot be used with a data object`;

  it("error, reference to a void interface", () => {
    const abap = `DATA mi_env TYPE REF TO if_function_test_environment.
mi_env=>clear_doubles( ).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.equal(message("mi_env"));
  });

  it("error, reference to a local class, instance method", () => {
    const issues = runProgram(lcl + `DATA lo TYPE REF TO lcl.
lo=>inst( ).`);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.equal(message("lo"));
  });

  it("error, reference to a local class, static method", () => {
    const issues = runProgram(lcl + `DATA lo TYPE REF TO lcl.
lo=>stat( ).`);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.equal(message("lo"));
  });

  it("error, CALL METHOD", () => {
    const issues = runProgram(lcl + `DATA lo TYPE REF TO lcl.
CALL METHOD lo=>stat.`);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.equal(message("lo"));
  });

  it("error, integer variable", () => {
    const issues = runProgram(`DATA lv TYPE i.
lv=>foo( ).`);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.equal(message("lv"));
  });

  it("error, read of a static attribute", () => {
    const issues = runProgram(lcl + `DATA lo TYPE REF TO lcl.
DATA lv TYPE i.
lv = lo=>sattr.`);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.equal(message("lo"));
  });

  it("error, write to a static attribute", () => {
    const issues = runProgram(lcl + `DATA lo TYPE REF TO lcl.
lo=>sattr = 1.`);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.equal(message("lo"));
  });

  it("error, me=>", () => {
    const issues = runProgram(`CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS inst.
    CLASS-METHODS stat.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD inst.
    me=>stat( ).
  ENDMETHOD.
  METHOD stat.
  ENDMETHOD.
ENDCLASS.`);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.equal(message("me"));
  });

  it("ok, class name", () => {
    const issues = runProgram(lcl + `DATA lv TYPE i.
lcl=>stat( ).
CALL METHOD lcl=>stat.
lv = lcl=>sattr.
lcl=>sattr = 1.`);
    expect(issues.length).to.equals(0);
  });

  it("ok, data object with the name of the class, the class is used", () => {
    const issues = runProgram(lcl + `DATA lcl TYPE REF TO lcl.
lcl=>stat( ).`);
    expect(issues.length).to.equals(0);
  });

  it("error, data object with the name of the class, instance method", () => {
    const issues = runProgram(lcl + `DATA lcl TYPE REF TO lcl.
lcl=>inst( ).`);
    expect(issues.length).to.equals(1);
    expect(issues[0].getMessage()).to.equal(`Method "inst" not static`);
  });
});

describe("syntax.ts, VALUE component of reference type, #3226", () => {
  const errors: {name: string, abap: string}[] = [
    {name: "character literal into REF TO object", abap: `
DATA: BEGIN OF result,
        locals TYPE REF TO object,
      END OF result.
result = VALUE #( locals = '' ).`},
    {name: "integer literal into REF TO object", abap: `
DATA: BEGIN OF result,
        locals TYPE REF TO object,
      END OF result.
result = VALUE #( locals = 1 ).`},
    {name: "string template into REF TO object", abap: `
DATA: BEGIN OF result,
        locals TYPE REF TO object,
      END OF result.
result = VALUE #( locals = |a| ).`},
    {name: "character literal into REF TO data", abap: `
DATA: BEGIN OF result,
        locals TYPE REF TO data,
      END OF result.
result = VALUE #( locals = '' ).`},
    {name: "object reference into REF TO data", abap: `
DATA: BEGIN OF result,
        locals TYPE REF TO data,
      END OF result.
DATA obj TYPE REF TO object.
result = VALUE #( locals = obj ).`},
    {name: "character literal into REF TO object, table row", abap: `
TYPES: BEGIN OF ty_row,
         locals TYPE REF TO object,
       END OF ty_row.
TYPES ty_tab TYPE STANDARD TABLE OF ty_row WITH EMPTY KEY.
DATA(tab) = VALUE ty_tab( ( locals = '' ) ).`},
    {name: "character literal into REF TO object, nested component", abap: `
DATA: BEGIN OF result,
        BEGIN OF sub,
          locals TYPE REF TO object,
        END OF sub,
      END OF result.
result = VALUE #( sub-locals = '' ).`},
    {name: "functional method returning an object reference into REF TO data", abap: `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS get RETURNING VALUE(r) TYPE REF TO lcl.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD get.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  DATA: BEGIN OF result,
          dref TYPE REF TO data,
        END OF result.
  result = VALUE #( dref = lcl=>get( ) ).`},
  ];

  for (const e of errors) {
    it(e.name + ", error", () => {
      const issues = runProgram(e.abap);
      expect(issues.length).to.equal(1);
    });
  }

  it("references into reference components, ok", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS get RETURNING VALUE(r) TYPE REF TO lcl.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD get.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  DATA: BEGIN OF result,
          locals TYPE REF TO object,
          lref   TYPE REF TO lcl,
          dref   TYPE REF TO data,
          iref   TYPE REF TO i,
        END OF result.
  DATA int TYPE i.
  DATA obj TYPE REF TO object.
  result = VALUE #( locals = NEW lcl( ) lref = lcl=>get( ) dref = REF #( int ) iref = REF #( int ) ).
  result = VALUE #( locals = VALUE #( ) dref = NEW i( ) iref = NEW #( ) lref = CAST #( obj ) ).
  result = VALUE #( locals = lcl=>get( ) lref = NEW #( ) dref = result-iref ).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(0);
  });

  it("void reference component, ok", () => {
    const abap = `
DATA: BEGIN OF result,
        locals TYPE REF TO cl_void_class,
      END OF result.
result = VALUE #( locals = '' ).`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(0);
  });

  it("CORRESPONDING # into generic field symbol from dereferenced data ref, 750, ok", () => {
    const abap = `
TYPES: BEGIN OF ty,
         bar TYPE i,
       END OF ty.
DATA c_table TYPE STANDARD TABLE OF ty WITH EMPTY KEY.
DATA c_line LIKE LINE OF c_table.
DATA lref TYPE REF TO data.
CREATE DATA lref LIKE LINE OF c_table.
ASSIGN lref->* TO FIELD-SYMBOL(<line>).
<line> = CORRESPONDING #( c_line ).`;
    const issues = runProgram(abap, [], Release.v750);
    expect(issues.length).to.equal(0);
  });
});

describe("syntax.ts, functional method result into a structure, table or reference parameter, #4675", () => {
  function build(call: string): string {
    return `INTERFACE lif.
ENDINTERFACE.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    INTERFACES lif.
    TYPES: BEGIN OF ty_s1, a TYPE c LENGTH 4, b TYPE i, END OF ty_s1.
    TYPES: BEGIN OF ty_s2, a TYPE c LENGTH 4, b TYPE i, END OF ty_s2.
    TYPES: BEGIN OF ty_s3, x TYPE c LENGTH 8, END OF ty_s3.
    TYPES ty_c4 TYPE c LENGTH 4.
    TYPES ty_c8 TYPE c LENGTH 8.
    TYPES ty_tc4 TYPE STANDARD TABLE OF ty_c4 WITH DEFAULT KEY.
    TYPES ty_tc4b TYPE STANDARD TABLE OF ty_c4 WITH DEFAULT KEY.
    TYPES ty_tstr TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
    TYPES ty_robj TYPE REF TO object.
    TYPES ty_rlcl TYPE REF TO lcl.
    TYPES ty_rlif TYPE REF TO lif.
    TYPES ty_rdata TYPE REF TO data.
    TYPES ty_ri TYPE REF TO i.
    TYPES ty_rstr TYPE REF TO string.
    METHODS get_s2 RETURNING VALUE(r) TYPE ty_s2.
    METHODS get_s3 RETURNING VALUE(r) TYPE ty_s3.
    METHODS get_tc4 RETURNING VALUE(r) TYPE ty_tc4.
    METHODS get_obj RETURNING VALUE(r) TYPE ty_robj.
    METHODS get_lcl RETURNING VALUE(r) TYPE ty_rlcl.
    METHODS get_ri RETURNING VALUE(r) TYPE ty_ri.
    METHODS imp_s1 IMPORTING foo TYPE ty_s1.
    METHODS imp_c8 IMPORTING foo TYPE ty_c8.
    METHODS imp_tc4 IMPORTING foo TYPE ty_tc4b.
    METHODS imp_tstr IMPORTING foo TYPE ty_tstr.
    METHODS imp_any_table IMPORTING foo TYPE ANY TABLE.
    METHODS imp_any IMPORTING foo TYPE any.
    METHODS imp_obj IMPORTING foo TYPE ty_robj.
    METHODS imp_lcl IMPORTING foo TYPE ty_rlcl.
    METHODS imp_lif IMPORTING foo TYPE ty_rlif.
    METHODS imp_rdata IMPORTING foo TYPE ty_rdata.
    METHODS imp_ri IMPORTING foo TYPE ty_ri.
    METHODS imp_rstr IMPORTING foo TYPE ty_rstr.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD get_s2.
  ENDMETHOD.
  METHOD get_s3.
  ENDMETHOD.
  METHOD get_tc4.
  ENDMETHOD.
  METHOD get_obj.
  ENDMETHOD.
  METHOD get_lcl.
  ENDMETHOD.
  METHOD get_ri.
  ENDMETHOD.
  METHOD imp_s1.
  ENDMETHOD.
  METHOD imp_c8.
  ENDMETHOD.
  METHOD imp_tc4.
  ENDMETHOD.
  METHOD imp_tstr.
  ENDMETHOD.
  METHOD imp_any_table.
  ENDMETHOD.
  METHOD imp_any.
  ENDMETHOD.
  METHOD imp_obj.
  ENDMETHOD.
  METHOD imp_lcl.
  ENDMETHOD.
  METHOD imp_lif.
  ENDMETHOD.
  METHOD imp_rdata.
  ENDMETHOD.
  METHOD imp_ri.
  ENDMETHOD.
  METHOD imp_rstr.
  ENDMETHOD.
ENDCLASS.
START-OF-SELECTION.
  DATA lo TYPE REF TO lcl.
  ${call}`;
  }

  const errors = [
    "lo->imp_s1( lo->get_s3( ) ).",
    "lo->imp_s1( foo = lo->get_s3( ) ).",
    "lo->imp_c8( lo->get_s3( ) ).",
    "lo->imp_tstr( lo->get_tc4( ) ).",
    "lo->imp_lcl( lo->get_obj( ) ).",
    "lo->imp_lif( lo->get_obj( ) ).",
    "lo->imp_rstr( lo->get_ri( ) ).",
  ];

  for (const call of errors) {
    it("error, " + call, () => {
      const issues = runProgram(build(call));
      expect(issues.length).to.equals(1);
      expect(issues[0].getMessage()).to.contain("Method parameter type not compatible");
    });
  }

  const ok = [
    "lo->imp_s1( lo->get_s2( ) ).",
    "lo->imp_tc4( lo->get_tc4( ) ).",
    "lo->imp_any_table( lo->get_tc4( ) ).",
    "lo->imp_any( lo->get_s3( ) ).",
    "lo->imp_obj( lo->get_lcl( ) ).",
    "lo->imp_obj( lo->get_obj( ) ).",
    "lo->imp_lif( lo->get_lcl( ) ).",
    "lo->imp_lcl( lo->get_lcl( ) ).",
    "lo->imp_rdata( lo->get_ri( ) ).",
    "lo->imp_ri( lo->get_ri( ) ).",
  ];

  for (const call of ok) {
    it("ok, " + call, () => {
      const issues = runProgram(build(call));
      expect(issues.length).to.equals(0);
    });
  }
});

describe("syntax.ts, dynamic attribute of a generic object reference", () => {
  const build = (body: string) => `
DATA mo_app TYPE REF TO object.
DATA lv_name TYPE string.
${body}`;

  it("write target", () => {
    const issues = runProgram(build(`mo_app->('MV_FLAG') = abap_true.`));
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("read, comparison", () => {
    const issues = runProgram(build(`IF mo_app->('MV_FLAG') = abap_true.
ENDIF.`));
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("read, interface attribute", () => {
    const issues = runProgram(build(`IF mo_app->('ZIF_DEMO~MV_VIEW') = abap_true.
ENDIF.`));
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("name in a variable", () => {
    const issues = runProgram(build(`mo_app->(lv_name) = abap_true.
DATA(lv_value) = mo_app->(lv_name).`));
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("static attribute of a generic object reference is still an error", () => {
    const issues = runProgram(build(`mo_app->mv_flag = abap_true.`));
    expect(issues.length).to.be.greaterThan(0);
  });
});

describe("syntax.ts, LINES OF and INSERT with a generically typed dref->*", () => {
  const build = (body: string) => `
DATA mr_tab TYPE REF TO data.
DATA lt_copy TYPE string_table.
${body}`;

  it("INSERT LINES OF INTO TABLE dref->*", () => {
    const issues = runProgram(build(`INSERT LINES OF lt_copy INTO TABLE mr_tab->*.`));
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("INSERT wa INTO TABLE dref->*", () => {
    const issues = runProgram(build(`INSERT \`a\` INTO TABLE mr_tab->*.`));
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("APPEND LINES OF dref->*", () => {
    const issues = runProgram(build(`APPEND LINES OF mr_tab->* TO lt_copy.`));
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("INSERT LINES OF dref->* INTO TABLE", () => {
    const issues = runProgram(build(`INSERT LINES OF mr_tab->* INTO TABLE lt_copy.`));
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("INSERT INTO dref->* INDEX, an index table is expected", () => {
    const issues = runProgram(build(`INSERT \`a\` INTO mr_tab->* INDEX 1.`));
    expect(issues[0]?.getMessage()).to.equal("INSERT target must be a table");
  });

  it("generic parameter, not dereferenced, is not a table", () => {
    const issues = runProgram(`
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS foo IMPORTING data TYPE data.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD foo.
    DATA lt_copy TYPE string_table.
    APPEND LINES OF data TO lt_copy.
  ENDMETHOD.
ENDCLASS.`);
    expect(issues[0]?.getMessage()).to.equal("LINES OF must be a table type");
  });

  it("APPEND LINES OF dref->* FROM, an index table is expected", () => {
    const issues = runProgram(build(`APPEND LINES OF mr_tab->* FROM 2 TO lt_copy.`));
    expect(issues[0]?.getMessage()).to.equal("LINES OF must be a table type");
  });
});

describe("syntax.ts, date compared with a function or method result of type i, #4726", () => {
  const prefix = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS m RETURNING VALUE(r) TYPE i.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD m.
  ENDMETHOD.
ENDCLASS.

DATA d TYPE d.
DATA i TYPE i.
DATA s TYPE string.
DATA t TYPE STANDARD TABLE OF i WITH EMPTY KEY.

START-OF-SELECTION.`;

  const okay: {name: string, code: string}[] = [
    {name: "strlen( )", code: `IF d = strlen( s ). ENDIF.`},
    {name: "strlen( ) on the left, <>", code: `IF strlen( s ) <> d. ENDIF.`},
    {name: "lines( ), <", code: `IF d < lines( t ). ENDIF.`},
    {name: "abs( ) of the date", code: `IF d = abs( d ). ENDIF.`},
    {name: "abs( ) on the left", code: `IF abs( d ) = d. ENDIF.`},
    {name: "method result", code: `IF d = lcl=>m( ). ENDIF.`},
    {name: "method result on the left", code: `IF lcl=>m( ) >= d. ENDIF.`},
    {name: "data object of type i", code: `IF d = i. ENDIF.`},
    {name: "BETWEEN", code: `IF d BETWEEN strlen( s ) AND strlen( s ). ENDIF.`},
    {name: "xsdbool", code: `DATA(b) = xsdbool( d = strlen( s ) ).`},
  ];

  for (const o of okay) {
    it("okay, " + o.name, () => {
      const issues = runProgram(prefix + "\n  " + o.code);
      expect(issues.length).to.equal(0, issues.map(i => i.getMessage()).join(", "));
    });
  }

  const errors: {name: string, code: string}[] = [
    {name: "data object in an arithmetic expression", code: `IF d = i + 1. ENDIF.`},
    {name: "function in an arithmetic expression", code: `IF d = strlen( s ) + 1. ENDIF.`},
    {name: "method result in an arithmetic expression", code: `IF lcl=>m( ) * 2 = d. ENDIF.`},
  ];

  for (const e of errors) {
    it("error, " + e.name, () => {
      const issues = runProgram(prefix + "\n  " + e.code);
      expect(issues[0]?.getMessage()).to.include("Arithmetic expression cannot be compared with non-numeric operand");
    });
  }
});

describe("syntax.ts, FIELD-SYMBOLS LIKE a generic type", () => {
  const message = "FIELD-SYMBOLS cannot be LIKE a generic type";
  const method = (body: string) => `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS run IMPORTING it TYPE STANDARD TABLE it_typed TYPE string_table.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD run.
${body}
  ENDMETHOD.
ENDCLASS.`;

  it("error, LIKE LINE OF a field symbol TYPE STANDARD TABLE", () => {
    const issues = runProgram(method(`
    FIELD-SYMBOLS <tab> TYPE STANDARD TABLE.
    FIELD-SYMBOLS <row> LIKE LINE OF <tab>.`));
    expect(issues[0]?.getMessage()).to.contain(message);
  });

  it("error, LIKE LINE OF a generic importing parameter", () => {
    const issues = runProgram(method(`
    FIELD-SYMBOLS <row> LIKE LINE OF it.`));
    expect(issues[0]?.getMessage()).to.contain(message);
  });

  it("ok, LIKE a field symbol TYPE ANY TABLE", () => {
    const issues = runProgram(method(`
    FIELD-SYMBOLS <tab> TYPE ANY TABLE.
    FIELD-SYMBOLS <copy> LIKE <tab>.`));
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("error, LIKE a field symbol TYPE any", () => {
    const issues = runProgram(method(`
    FIELD-SYMBOLS <any> TYPE any.
    FIELD-SYMBOLS <copy> LIKE <any>.`));
    expect(issues[0]?.getMessage()).to.contain(message);
  });

  it("ok, TYPE a generic type", () => {
    const issues = runProgram(method(`
    FIELD-SYMBOLS <tab> TYPE STANDARD TABLE.
    FIELD-SYMBOLS <row> TYPE any.
    ASSIGN it TO <tab>.
    LOOP AT <tab> ASSIGNING <row>.
    ENDLOOP.`));
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, LIKE LINE OF a typed table", () => {
    const issues = runProgram(method(`
    FIELD-SYMBOLS <row> LIKE LINE OF it_typed.
    LOOP AT it_typed ASSIGNING <row>.
    ENDLOOP.`));
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, LIKE a typed field symbol", () => {
    const issues = runProgram(method(`
    FIELD-SYMBOLS <tab> TYPE string_table.
    FIELD-SYMBOLS <copy> LIKE <tab>.`));
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });
});

describe("syntax.ts, LIKE a field symbol TYPE c, n, x or p without a length", () => {
  const method = (body: string) => `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS run.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD run.
${body}
  ENDMETHOD.
ENDCLASS.`;

  for (const type of ["c", "n", "x", "p"]) {
    it("error, DATA LIKE a field symbol TYPE " + type, () => {
      const issues = runProgram(method(`
    FIELD-SYMBOLS <val> TYPE ${type}.
    DATA copy LIKE <val>.`));
      expect(issues[0]?.getMessage()).to.contain("DATA definition cannot be generic");
    });

    it("error, DATA LIKE REF TO a field symbol TYPE " + type, () => {
      const issues = runProgram(method(`
    FIELD-SYMBOLS <val> TYPE ${type}.
    DATA ref LIKE REF TO <val>.`));
      expect(issues[0]?.getMessage()).to.contain("LIKE REF TO not possible");
    });

    it("ok, FIELD-SYMBOLS LIKE a field symbol TYPE " + type, () => {
      const issues = runProgram(method(`
    FIELD-SYMBOLS <val> TYPE ${type}.
    FIELD-SYMBOLS <copy> LIKE <val>.`));
      expect(issues[0]?.getMessage()).to.equal(undefined);
    });
  }

  it("ok, LIKE a field symbol with a length", () => {
    const issues = runProgram(method(`
    FIELD-SYMBOLS <c> TYPE c LENGTH 10.
    FIELD-SYMBOLS <n> TYPE n LENGTH 4.
    FIELD-SYMBOLS <x> TYPE x LENGTH 2.
    FIELD-SYMBOLS <p> TYPE p LENGTH 8 DECIMALS 2.
    DATA c_copy LIKE <c>.
    DATA n_ref LIKE REF TO <n>.
    FIELD-SYMBOLS <x_copy> LIKE <x>.
    DATA p_copy LIKE <p>.`));
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, LIKE a variable TYPE c, it has the length 1", () => {
    const issues = runProgram(method(`
    DATA val TYPE c.
    DATA copy LIKE val.
    DATA ref LIKE REF TO val.`));
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ok, a field symbol TYPE c or p is used, not named in LIKE", () => {
    const issues = runProgram(method(`
    DATA text TYPE c LENGTH 10 VALUE 'abc'.
    DATA amount TYPE p LENGTH 8 DECIMALS 2.
    DATA ref TYPE REF TO data.
    FIELD-SYMBOLS <c> TYPE c.
    FIELD-SYMBOLS <p> TYPE p.
    ASSIGN text TO <c>.
    ASSIGN amount TO <p>.
    <p> = <p> + 1.
    GET REFERENCE OF <c> INTO ref.
    WRITE / <c>.`));
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });
});

describe("syntax.ts, LIKE a generically typed data object, STATICS", () => {
  const form = (body: string) => `FORM bar USING it TYPE ANY TABLE.
  FIELD-SYMBOLS <tab> TYPE STANDARD TABLE.
  FIELD-SYMBOLS <any> TYPE any.
  DATA typed TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
  DATA refs TYPE STANDARD TABLE OF REF TO data WITH DEFAULT KEY.
  DATA objs TYPE STANDARD TABLE OF REF TO object WITH DEFAULT KEY.
  ${body}
ENDFORM.`;

  const errors = [
    {code: `STATICS row LIKE LINE OF <tab>.`, message: "STATICS definition cannot be generic"},
    {code: `STATICS row LIKE <any>.`, message: "STATICS definition cannot be generic"},
    {code: `STATICS row TYPE STANDARD TABLE.`, message: "STATICS definition cannot be generic"},
  ];
  for (const e of errors) {
    it("error, " + e.code, () => {
      const issues = runProgram(form(e.code));
      expect(issues[0]?.getMessage()).to.include(e.message);
    });
  }

  const fine = [
    `FIELD-SYMBOLS <row> LIKE LINE OF typed.`,
    // a row that is a generic reference is a complete type
    `FIELD-SYMBOLS <row> LIKE LINE OF refs.`,
    `FIELD-SYMBOLS <row> LIKE LINE OF objs.`,
    `FIELD-SYMBOLS <row> TYPE any.`,
    `STATICS row LIKE LINE OF typed.`,
    `STATICS row LIKE LINE OF refs.`,
    `STATICS row TYPE REF TO data.`,
    `STATICS row TYPE STANDARD TABLE OF i WITH DEFAULT KEY.`,
  ];
  for (const code of fine) {
    it("ok, " + code, () => {
      const issues = runProgram(form(code));
      expect(issues[0]?.getMessage()).to.equal(undefined);
    });
  }
});

describe("syntax.ts, CORRESPONDING into row of generic table", () => {
  it("APPEND INITIAL LINE ASSIGNING, then CORRESPONDING #( ), ok", () => {
    const abap = `
DATA msg_display TYPE string_table.
FIELD-SYMBOLS <display_tab> TYPE table.
APPEND INITIAL LINE TO <display_tab> ASSIGNING FIELD-SYMBOL(<display_row>).
<display_row> = CORRESPONDING #( msg_display ).`;
    const issues = runProgram(abap, [], Release.v750);
    expect(issues.length).to.equal(0, issues.map(i => i.getMessage()).join(", "));
  });

  it("APPEND INITIAL LINE ASSIGNING, then lines( ) of the row, error", () => {
    const abap = `
FIELD-SYMBOLS <display_tab> TYPE table.
APPEND INITIAL LINE TO <display_tab> ASSIGNING FIELD-SYMBOL(<display_row>).
ASSERT lines( <display_row> ) = 1.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(`"<display_row>" is not an internal table`);
  });
});

describe("syntax.ts, APPEND VALUE with a data object named value", () => {
  const program = (name: string) => `
TYPES: BEGIN OF ty_column,
         columnname TYPE string,
         r_column   TYPE REF TO object,
       END OF ty_column,
       ty_columns TYPE STANDARD TABLE OF ty_column WITH DEFAULT KEY.

CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS get RETURNING VALUE(${name}) TYPE ty_columns.
  PRIVATE SECTION.
    DATA mt_columns TYPE ty_columns.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD get.
    LOOP AT mt_columns INTO DATA(ls_column).
      APPEND VALUE #( columnname = ls_column-columnname
                      r_column   = ls_column-r_column ) TO ${name}.
    ENDLOOP.
  ENDMETHOD.
ENDCLASS.`;

  it("returning parameter named value, error", () => {
    const issues = runProgram(program("value"));
    expect(issues[0]?.getMessage()).to.equal(`An explicit work area is necessary in the OO context. Use "APPEND wa TO VALUE [SORTED BY]".`);
  });

  it("returning parameter named result, ok", () => {
    const issues = runProgram(program("result"));
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });
});

describe("syntax.ts, protected attribute via reference typed with a subclass", () => {
  const program = (refType: string) => `
CLASS lcl_container DEFINITION DEFERRED.

CLASS lcl_control DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS run IMPORTING parent TYPE REF TO ${refType}.
  PROTECTED SECTION.
    DATA control_id TYPE string.
  PRIVATE SECTION.
    CLASS-METHODS initialize IMPORTING parent TYPE REF TO ${refType}.
ENDCLASS.

CLASS lcl_container DEFINITION INHERITING FROM lcl_control.
ENDCLASS.

CLASS lcl_control IMPLEMENTATION.
  METHOD run.
    initialize( parent ).
  ENDMETHOD.
  METHOD initialize.
    DATA(lv_id) = parent->control_id.
  ENDMETHOD.
ENDCLASS.

CLASS lcl_container IMPLEMENTATION.
ENDCLASS.`;

  it("accessed in the declaring class via a subclass reference, error", () => {
    const issues = runProgram(program("lcl_container"));
    expect(issues[0]?.getMessage()).to.equal(`Attribute "control_id" is protected and cannot be accessed`);
  });

  it("accessed in the declaring class via a reference of its own type, ok", () => {
    const issues = runProgram(program("lcl_control"));
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });
});

describe("syntax.ts, APPEND VALUE with a data object named value in scope, other target", () => {
  it("value is a string or a table, target is another table, ok", () => {
    const abap = `
TYPES: BEGIN OF ty_row,
         name TYPE string,
       END OF ty_row,
       ty_rows TYPE STANDARD TABLE OF ty_row WITH EMPTY KEY.

CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS value_is_string IMPORTING value TYPE string.
    METHODS value_is_table IMPORTING value TYPE ty_rows.
  PRIVATE SECTION.
    DATA mt_rows TYPE ty_rows.
ENDCLASS.

CLASS lcl IMPLEMENTATION.
  METHOD value_is_string.
    APPEND VALUE #( name = value ) TO mt_rows.
  ENDMETHOD.
  METHOD value_is_table.
    APPEND VALUE #( name = 'A' ) TO mt_rows.
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });
});

describe("syntax.ts, floating point and rounding functions in one arithmetic expression", () => {
  const head = `
CONSTANTS lc_radius TYPE i VALUE 110.
DATA lv_cx TYPE i VALUE 118.
DATA lv_angle TYPE f.
DATA lv_dx TYPE f.
DATA lv_dec TYPE decfloat34.
DATA lv_x TYPE i.
DATA lv_s TYPE string.`;
  const expectError = (abap: string) => {
    const issues = runProgram(head + "\n" + abap);
    expect(issues[0]?.getMessage()).to.contain("Illegal combination of mathematical functions");
  };
  const expectOk = (abap: string) => {
    const issues = runProgram(head + "\n" + abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  };

  it("sin( ) inside round( ), error", () => {
    expectError(`lv_x = lv_cx + round( val = lc_radius * sin( lv_angle ) dec = 0 ).`);
  });

  it("sin( ) inside round( ), inline declaration, error", () => {
    expectError(`DATA(lv_y) = lv_cx + round( val = lc_radius * sin( lv_angle ) dec = 0 ).`);
  });

  it("round( ) next to tan( ), error", () => {
    expectError(`lv_dx = round( val = lv_dec dec = 2 ) + tan( lv_dx ).`);
  });

  it("exp( ), log( ), log10( ) and sqrt( ) with a rounding function, ok", () => {
    expectOk(`lv_dx = round( val = lv_dec dec = 2 ) + sqrt( lv_dx ).
lv_dec = exp( lv_dx ) * rescale( val = lv_dec dec = 2 ).
lv_x = round( val = log( lv_dx ) dec = 0 ) + log10( lv_dec ).
lv_dec = sqrt( round( val = lv_x dec = 1 ) ).`);
  });

  it("cos( ) inside abs( ) inside rescale( ), error", () => {
    expectError(`lv_dec = rescale( val = abs( cos( lv_angle ) ) dec = 2 ).`);
  });

  it("the float part in a statement of its own, ok", () => {
    expectOk(`lv_dx = lc_radius * sin( lv_angle ).
lv_x = lv_cx + round( val = lv_dx dec = 0 ).`);
  });

  it("reported again when the syntax of the unchanged object runs again", () => {
    const abap = head + "\nlv_x = lv_cx + round( val = lc_radius * sin( lv_angle ) dec = 0 ).";
    const reg = new Registry().addFile(new MemoryFile("zfoobar.prog.abap", abap));
    reg.parse();
    const obj = getABAPObjects(reg)[0];
    const message = "Illegal combination of mathematical functions";
    expect(new SyntaxLogic(reg, obj).run().issues[0]?.getMessage()).to.contain(message);
    obj.syntaxResult = undefined;
    expect(new SyntaxLogic(reg, obj).run().issues[0]?.getMessage()).to.contain(message);
  });

  it("reported once, the expression is part of a nested source", () => {
    const issues = runProgram(head + "\nlv_x = lv_cx + ( 1 + round( val = lc_radius * sin( lv_angle ) dec = 0 ) ).");
    expect(issues.length).to.equal(1);
  });

  it("an arithmetic expression inside a method call argument of its own, error", () => {
    expectError(`lv_s = condense( round( val = lc_radius * sin( lv_angle ) dec = 0 ) ).`);
  });

  it("one family alone, ok", () => {
    expectOk(`lv_dec = round( val = lv_dec dec = 2 ).
lv_dx = sqrt( lv_dx ) * sin( lv_angle ).
lv_x = round( val = lc_radius * lv_cx dec = 0 ).`);
  });

  it("separate expressions, a string template and strlen( ), ok", () => {
    expectOk(`lv_s = |{ sin( lv_angle ) } { round( val = lv_dec dec = 2 ) }|.
lv_x = round( val = strlen( lv_s ) dec = 0 ) + lc_radius.`);
  });

  it("a method of the class named sin, ok", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS sin IMPORTING val TYPE f RETURNING VALUE(rv) TYPE i.
    METHODS run.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD sin.
    rv = val.
  ENDMETHOD.
  METHOD run.
    DATA lv_x TYPE i.
    DATA lv_angle TYPE f.
    lv_x = round( val = sin( lv_angle ) dec = 0 ).
  ENDMETHOD.
ENDCLASS.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });
});

describe("syntax.ts, release of built-in types, functions and inline FINAL( )", () => {
  const expectError = (abap: string, release: ABAPRelease, message: string) => {
    const issues = runProgram(abap, [], release);
    expect(issues[0]?.getMessage()).to.equal(message);
  };
  const expectOk = (abap: string, release?: ABAPRelease) => {
    const issues = runProgram(abap, [], release);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  };

  it("TYPE utclong, error in 702", () => {
    expectError(`DATA ts TYPE utclong.`, Release.v702, "Type UTCLONG requires 7.54");
  });

  it("TYPE utclong, error in 753", () => {
    expectError(`TYPES ty TYPE utclong.`, Release.v753, "Type UTCLONG requires 7.54");
  });

  it("TYPE REF TO utclong, error in 750", () => {
    expectError(`DATA ts TYPE REF TO utclong.`, Release.v750, "Type UTCLONG requires 7.54");
  });

  it("TYPE utclong, ok in 754", () => {
    expectOk(`DATA ts TYPE utclong.`, Release.v754);
  });

  it("TYPE utclong, ok in open-abap", () => {
    expectOk(`DATA ts TYPE utclong.`, Release["open-abap"]);
  });

  it("TYPE utclong, ok in newest", () => {
    expectOk(`DATA ts TYPE utclong.`);
  });

  it("TYPE int8, error in 740sp08", () => {
    expectError(`DATA i TYPE int8.`, Release.v740sp08, "Type INT8 requires 7.50");
  });

  it("TABLE OF int8, error in 702", () => {
    expectError(`DATA t TYPE STANDARD TABLE OF int8 WITH DEFAULT KEY.`, Release.v702, "Type INT8 requires 7.50");
  });

  it("TYPE int8, ok in 750", () => {
    expectOk(`DATA i TYPE int8.`, Release.v750);
  });

  it("TYPE int8, local type with the same name, ok in 702", () => {
    expectOk(`TYPES int8 TYPE i.
DATA i TYPE int8.`, Release.v702);
  });

  it("TYPE utclong, local type with the same name, ok in 750", () => {
    expectOk(`TYPES utclong TYPE p LENGTH 16 DECIMALS 7.
DATA ts TYPE utclong.`, Release.v750);
  });

  it("utclong_current( ), error in 750", () => {
    expectError(`DATA ts TYPE string.
ts = utclong_current( ).`, Release.v750, "utclong_current( ) requires 7.54");
  });

  it("utclong_add( ), error in 753", () => {
    expectError(`DATA ts TYPE string.
ts = utclong_add( val = ts days = 1 ).`, Release.v753, "utclong_add( ) requires 7.54");
  });

  it("utclong_diff( ), error in 750", () => {
    expectError(`DATA d TYPE decfloat34.
DATA ts TYPE string.
d = utclong_diff( high = ts low = ts ).`, Release.v750, "utclong_diff( ) requires 7.54");
  });

  it("utclong_current( ), ok in 754", () => {
    expectOk(`DATA ts TYPE utclong.
ts = utclong_current( ).`, Release.v754);
  });

  it("utclong_current( ), ok in open-abap", () => {
    expectOk(`DATA ts TYPE utclong.
ts = utclong_current( ).`, Release["open-abap"]);
  });

  it("class using utclong, error in 750", () => {
    const abap = `
CLASS lcl DEFINITION FINAL CREATE PUBLIC.
  PUBLIC SECTION.
    METHODS now RETURNING VALUE(r) TYPE utclong.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD now.
    r = utclong_current( ).
  ENDMETHOD.
ENDCLASS.`;
    expectError(abap, Release.v750, "Type UTCLONG requires 7.54");
    expectOk(abap, Release.v754);
  });

  it("ipow( ), error in 702", () => {
    expectError(`DATA i TYPE i.
i = ipow( base = 2 exp = 3 ).`, Release.v702, "ipow( ) requires 7.40 SP02");
  });

  it("ipow( ), ok in 740sp02", () => {
    expectOk(`DATA i TYPE i.
i = ipow( base = 2 exp = 3 ).`, Release.v740sp02);
  });

  it("contains( ) as a condition, error in 700", () => {
    expectError(`DATA s TYPE string.
IF contains( val = s sub = \`a\` ).
ENDIF.`, Release.v700, "contains( ) requires 7.02");
  });

  it("predicative method call, error in 740sp05", () => {
    expectError(`CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS foo RETURNING VALUE(r) TYPE abap_bool.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD foo.
    IF foo( ).
    ENDIF.
  ENDMETHOD.
ENDCLASS.`, Release.v740sp05, "Predicative method calls require 7.40 SP08");
  });

  it("predicative method call, ok in 740sp08", () => {
    expectOk(`CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS foo RETURNING VALUE(r) TYPE abap_bool.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD foo.
    IF foo( ).
    ENDIF.
  ENDMETHOD.
ENDCLASS.`, Release.v740sp08);
  });

  it("contains( ) as a condition, ok in 702", () => {
    expectOk(`DATA s TYPE string.
IF contains( val = s sub = \`a\` ).
ENDIF.`, Release.v702);
  });

  it("xsdbool( ) with a variable, error in 740sp05", () => {
    expectError(`DATA b TYPE abap_bool.
DATA c TYPE c LENGTH 1.
b = xsdbool( c ).`, Release.v740sp05, "xsdbool( ) requires 7.40 SP08");
  });

  it("xsdbool( ), ok in 740sp08", () => {
    expectOk(`DATA b TYPE abap_bool.
b = xsdbool( 1 = 1 ).`, Release.v740sp08);
  });

  it("local method named like a built-in function, ok in 702", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS xsdbool IMPORTING val TYPE i RETURNING VALUE(r) TYPE abap_bool.
    METHODS line_exists IMPORTING val TYPE i RETURNING VALUE(r) TYPE abap_bool.
    METHODS run.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD xsdbool.
  ENDMETHOD.
  METHOD line_exists.
  ENDMETHOD.
  METHOD run.
    DATA b TYPE abap_bool.
    DATA lo TYPE REF TO lcl.
    b = xsdbool( 1 ).
    b = lo->line_exists( 2 ).
  ENDMETHOD.
ENDCLASS.`;
    expectOk(abap, Release.v702);
  });

  it("built-in names in comments and literals, ok in 702", () => {
    expectOk(`* utclong_current( ) TYPE utclong
DATA s TYPE string.
s = 'utclong_current( ) xsdbool( ) int8'. " TYPE int8`, Release.v702);
  });

  it("RFC with PARAMETER-TABLE, error in 750", () => {
    expectError(`DATA ptab TYPE abap_func_parmbind_tab.
DATA etab TYPE abap_func_excpbind_tab.
CALL FUNCTION 'RFC_PING' DESTINATION 'NONE'
  PARAMETER-TABLE ptab
  EXCEPTION-TABLE etab.`, Release.v750, "PARAMETER-TABLE and EXCEPTION-TABLE in RFC require 7.57");
  });

  it("RFC with EXCEPTION-TABLE only, error in 756", () => {
    expectError(`DATA etab TYPE abap_func_excpbind_tab.
CALL FUNCTION 'RFC_PING' DESTINATION 'NONE'
  EXCEPTION-TABLE etab.`, Release.v756, "PARAMETER-TABLE and EXCEPTION-TABLE in RFC require 7.57");
  });

  it("RFC with PARAMETER-TABLE, ok in 757", () => {
    expectOk(`DATA ptab TYPE abap_func_parmbind_tab.
DATA etab TYPE abap_func_excpbind_tab.
CALL FUNCTION 'RFC_PING' DESTINATION 'NONE'
  PARAMETER-TABLE ptab
  EXCEPTION-TABLE etab.`, Release.v757);
  });

  it("local call with PARAMETER-TABLE, ok in 702", () => {
    expectOk(`DATA ptab TYPE abap_func_parmbind_tab.
DATA etab TYPE abap_func_excpbind_tab.
CALL FUNCTION 'RFC_PING'
  PARAMETER-TABLE ptab
  EXCEPTION-TABLE etab.`, Release.v702);
  });

  it("RFC with a static parameter list, ok in 750", () => {
    expectOk(`DATA lv_msg TYPE c LENGTH 255.
CALL FUNCTION 'RFC_PING' DESTINATION 'NONE'
  EXCEPTIONS
    system_failure = 1 MESSAGE lv_msg
    OTHERS         = 2.`, Release.v750);
  });

  it("inline FINAL( ), error in 750", () => {
    expectError(`FINAL(x) = 41.
WRITE x.`, Release.v750, "Inline declaration FINAL( ) requires 7.57");
  });

  it("inline FINAL( ), error in 756", () => {
    expectError(`FINAL(x) = 41.`, Release.v756, "Inline declaration FINAL( ) requires 7.57");
  });

  it("inline FINAL( ), ok in 757", () => {
    expectOk(`FINAL(x) = 41.
WRITE x.`, Release.v757);
  });

  it("field named final with length, ok in 750", () => {
    expectOk(`DATA final TYPE c LENGTH 10.
final(2) = 'ab'.`, Release.v750);
  });

  it("field named final with offset and length, ok in 702", () => {
    expectOk(`DATA final TYPE c LENGTH 10.
final+1(2) = 'ab'.`, Release.v702);
  });

  it("field named final with length, ok in 757", () => {
    expectOk(`DATA final TYPE c LENGTH 10.
final(2) = 'ab'.
final+1(2) = 'ab'.`, Release.v757);
  });

  it("data objects final and data with a variable length, substring access", () => {
    expectOk(`DATA final TYPE c LENGTH 5 VALUE 'abcde'.
DATA data TYPE c LENGTH 5 VALUE 'abcde'.
DATA len TYPE i VALUE 2.
final(len) = 'xy'.
data(len) = 'xy'.
WRITE: / final, / data, / len.`, Release.v757);
  });

  it("data object final with a constant length, substring checked against the field", () => {
    expectError(`DATA final TYPE c LENGTH 1.
CONSTANTS len TYPE i VALUE 2.
final(len) = 'xy'.`, Release.v757, "Length 2 exceeds the remaining length 1 of the field");
  });

  it("data object data as a method argument, substring access", () => {
    expectOk(`CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS m EXPORTING ev TYPE c.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD m.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  DATA data TYPE c LENGTH 5.
  DATA len TYPE i VALUE 2.
  lcl=>m( IMPORTING ev = data(len) ).`, Release.v757);
  });

  it("data object data, SELECT INTO @DATA( ) is an inline declaration", () => {
    expectOk(`DATA data TYPE c LENGTH 5.
SELECT SINGLE carrid FROM scarr INTO @DATA(x).
WRITE x.`, Release.v757);
  });

  it("importing parameter data, SELECT INTO @DATA( ) is an inline declaration", () => {
    expectOk(`CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS m IMPORTING data TYPE string.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD m.
    SELECT SINGLE carrid FROM scarr INTO @DATA(x).
    WRITE x.
  ENDMETHOD.
ENDCLASS.`, Release.v757);
  });

  it("importing parameter data, SELECT INTO TABLE @DATA( ) is an inline declaration", () => {
    expectOk(`CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS m IMPORTING data TYPE string.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD m.
    SELECT carrid FROM scarr INTO TABLE @DATA(tab).
    WRITE lines( tab ).
  ENDMETHOD.
ENDCLASS.`, Release.v757);
  });

  it("importing parameter data, SELECT INTO a list of @DATA( ) are inline declarations", () => {
    expectOk(`CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS m IMPORTING data TYPE string.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD m.
    SELECT SINGLE carrid, carrname FROM scarr INTO (@DATA(a), @DATA(b)).
    WRITE: a, b.
  ENDMETHOD.
ENDCLASS.`, Release.v757);
  });

  it("importing parameter final, SELECT INTO @FINAL( ) is an inline declaration", () => {
    expectOk(`CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS m IMPORTING final TYPE string.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD m.
    SELECT SINGLE carrid FROM scarr INTO @FINAL(x).
    WRITE x.
  ENDMETHOD.
ENDCLASS.`, Release.v757);
  });

  it("data object final, name in parentheses is not a data object, inline declaration", () => {
    expectOk(`DATA final TYPE c LENGTH 5 VALUE 'abcde'.
final(newvar) = 'xy'.
WRITE newvar.`, Release.v757);
  });

  it("no data object final, FINAL( ) declares an existing name again", () => {
    expectError(`DATA len TYPE i VALUE 2.
FINAL(len) = 'xy'.`, Release.v757, "Variable name \"len\" already defined");
  });

  it("APPEND short form ASSIGNING, table with header line", () => {
    const abap = `
DATA itab TYPE i OCCURS 0 WITH HEADER LINE.
FIELD-SYMBOLS <fs> LIKE LINE OF itab.
APPEND itab ASSIGNING <fs>.
WRITE <fs>.`;
    expect(runProgram(abap).length).to.equal(0);
  });

  it("APPEND short form ASSIGNING, table with header line, void row type", () => {
    const abap = `
DATA itab LIKE voided_struct OCCURS 0 WITH HEADER LINE.
FIELD-SYMBOLS <fs> LIKE LINE OF itab.
APPEND itab ASSIGNING <fs>.`;
    expect(runProgram(abap).length).to.equal(0);
  });

  it("APPEND short form REFERENCE INTO, table with header line", () => {
    const abap = `
DATA itab TYPE i OCCURS 0 WITH HEADER LINE.
APPEND itab REFERENCE INTO DATA(ref).
WRITE ref->*.`;
    expect(runProgram(abap).length).to.equal(0);
  });

  it("APPEND short form ASSIGNING, no header line, error", () => {
    const abap = `
DATA wa TYPE i.
FIELD-SYMBOLS <fs> TYPE i.
APPEND wa ASSIGNING <fs>.`;
    const issues = runProgram(abap);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.contain("APPEND to non table type");
  });

  it("SELECT, old syntax host variable via interface attribute reference", () => {
    const abap = `
INTERFACE lif_profile.
  TYPES: BEGIN OF ty_data,
           mv_project_id TYPE i,
         END OF ty_data.
  DATA mh_data TYPE REF TO ty_data.
ENDINTERFACE.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    INTERFACES lif_profile.
    METHODS run.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD run.
    DATA lt TYPE STANDARD TABLE OF voided_table.
    SELECT * FROM voided_table INTO TABLE lt
      WHERE project_id EQ lif_profile~mh_data->mv_project_id.
  ENDMETHOD.
ENDCLASS.`;
    expect(runProgram(abap).length).to.equal(0);
  });

  it("SELECT, old syntax host variable via interface attribute reference, unknown component", () => {
    const abap = `
INTERFACE lif_profile.
  TYPES: BEGIN OF ty_data,
           mv_project_id TYPE i,
         END OF ty_data.
  DATA mh_data TYPE REF TO ty_data.
ENDINTERFACE.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    INTERFACES lif_profile.
    METHODS run.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD run.
    DATA lt TYPE STANDARD TABLE OF voided_table.
    SELECT * FROM voided_table INTO TABLE lt
      WHERE project_id EQ lif_profile~mh_data->not_there.
  ENDMETHOD.
ENDCLASS.`;
    expect(runProgram(abap).length).to.equal(1);
  });

});

describe("syntax.ts, string template NUMBER on a generic operand", () => {
  const msg = "Cannot apply NUMBER to this type";

  it("field symbol TYPE any, error", () => {
    const abap = `
DATA lr_number TYPE REF TO data.
DATA lv_text TYPE string.
FIELD-SYMBOLS <number> TYPE any.
CREATE DATA lr_number TYPE p LENGTH 16 DECIMALS 2.
ASSIGN lr_number->* TO <number>.
lv_text = |{ <number> NUMBER = USER }|.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.include(msg);
  });

  it("parameters TYPE data, simple, clike, csequence, error", () => {
    for (const type of ["data", "simple", "clike", "csequence"]) {
      const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS format IMPORTING iv TYPE ${type} RETURNING VALUE(rv) TYPE string.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD format.
    rv = |{ iv NUMBER = RAW }|.
  ENDMETHOD.
ENDCLASS.`;
      const issues = runProgram(abap);
      expect(issues[0]?.getMessage(), type).to.include(msg);
    }
  });

  it("numeric types and generic numeric, ok", () => {
    for (const type of ["i", "p", "f", "decfloat34", "numeric", "int8"]) {
      const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS format IMPORTING iv TYPE ${type} RETURNING VALUE(rv) TYPE string.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD format.
    rv = |{ iv NUMBER = USER }|.
  ENDMETHOD.
ENDCLASS.`;
      const issues = runProgram(abap);
      expect(issues[0]?.getMessage(), type).to.equal(undefined);
    }
  });

  it("other options on a generic operand and NUMBER on a void type, ok", () => {
    const abap = `
DATA lv_text TYPE string.
DATA lv_void TYPE zvoided_type.
FIELD-SYMBOLS <any> TYPE any.
ASSIGN lv_text TO <any>.
lv_text = |{ <any> WIDTH = 10 ALIGN = LEFT }|.
lv_text = |{ <any> ALPHA = OUT }|.
lv_text = |{ lv_void NUMBER = USER }|.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("ALPHA on field symbols typed data, simple and csequence, ok", () => {
    const abap = `
DATA r TYPE string.
FIELD-SYMBOLS <data> TYPE data.
FIELD-SYMBOLS <simple> TYPE simple.
FIELD-SYMBOLS <csequence> TYPE csequence.
r = |{ <data> ALPHA = IN }|.
r = |{ <simple> ALPHA = OUT }|.
r = |{ <csequence> ALPHA = OUT }|.`;
    const issues = runProgram(abap);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });
});

describe("syntax.ts, LINES OF with STEP and USING KEY in APPEND and INSERT", () => {
  const prefix = `
DATA itab TYPE STANDARD TABLE OF i WITH EMPTY KEY.
DATA jtab TYPE STANDARD TABLE OF i WITH EMPTY KEY WITH NON-UNIQUE SORTED KEY sec COMPONENTS table_line.
DATA n TYPE i VALUE 2.
START-OF-SELECTION.`;

  it("STEP and USING KEY, ok", () => {
    const issues = runProgram(prefix + `
  APPEND LINES OF jtab STEP 2 TO itab.
  APPEND LINES OF jtab FROM 1 TO 5 STEP n TO itab.
  APPEND LINES OF jtab STEP 1 - 2 USING KEY sec TO itab.
  INSERT LINES OF jtab FROM 2 STEP 2 INTO itab INDEX 1.
  INSERT LINES OF jtab STEP n USING KEY sec INTO TABLE itab.`);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("APPEND, unknown variable in STEP", () => {
    const issues = runProgram(prefix + `
  APPEND LINES OF jtab STEP unknown TO itab.`);
    expect(issues[0]?.getMessage()).to.contain("unknown");
  });

  it("INSERT, unknown variable in STEP", () => {
    const issues = runProgram(prefix + `
  INSERT LINES OF jtab STEP unknown INTO TABLE itab.`);
    expect(issues[0]?.getMessage()).to.contain("unknown");
  });
});

describe("syntax.ts, REF with DEFAULT", () => {
  const prefix = `
DATA itab TYPE STANDARD TABLE OF i WITH EMPTY KEY.
DATA x TYPE i.
START-OF-SELECTION.
  DATA(e) = REF #( x ).`;

  it("REF DEFAULT, ok", () => {
    const issues = runProgram(prefix + `
  DATA(d) = REF #( itab[ 4 ] DEFAULT e ).
  d->* = 2.`);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("REF DEFAULT, unknown variable", () => {
    const issues = runProgram(prefix + `
  DATA(d) = REF #( itab[ 4 ] DEFAULT unknown ).`);
    expect(issues[0]?.getMessage()).to.contain("unknown");
  });
});

describe("syntax.ts, visibility of aliases", () => {
  const intf = `INTERFACE zif_alias PUBLIC.
  METHODS run_pub.
  METHODS run_prot.
  METHODS run_priv.
  CLASS-METHODS stat_priv.
  DATA mv_priv TYPE i.
ENDINTERFACE.`;

  const clas = `CLASS zcl_alias DEFINITION PUBLIC CREATE PUBLIC GLOBAL FRIENDS zcl_alias_friend.
  PUBLIC SECTION.
    INTERFACES zif_alias.
    ALIASES run_pub FOR zif_alias~run_pub.
    METHODS own.
  PROTECTED SECTION.
    ALIASES run_prot FOR zif_alias~run_prot.
  PRIVATE SECTION.
    ALIASES run_priv FOR zif_alias~run_priv.
    ALIASES stat_priv FOR zif_alias~stat_priv.
    ALIASES mv_priv FOR zif_alias~mv_priv.
ENDCLASS.

CLASS zcl_alias IMPLEMENTATION.
  METHOD own.
    DATA lv TYPE i.
    DATA lo TYPE REF TO zcl_alias.
    run_priv( ).
    me->run_prot( ).
    stat_priv( ).
    lv = mv_priv.
    CREATE OBJECT lo.
    lo->run_priv( ).
    lv = lo->mv_priv.
  ENDMETHOD.
  METHOD zif_alias~run_pub.
  ENDMETHOD.
  METHOD zif_alias~run_prot.
  ENDMETHOD.
  METHOD zif_alias~run_priv.
  ENDMETHOD.
  METHOD zif_alias~stat_priv.
  ENDMETHOD.
ENDCLASS.`;

  const other = (name: string, body: string, inheriting = "") => `CLASS ${name} DEFINITION PUBLIC ${inheriting}CREATE PUBLIC.
  PUBLIC SECTION.
    METHODS run.
ENDCLASS.

CLASS ${name} IMPLEMENTATION.
  METHOD run.
    DATA lv TYPE i.
    DATA lo TYPE REF TO zcl_alias.
    CREATE OBJECT lo.
${body}
  ENDMETHOD.
ENDCLASS.`;

  const friend = other("zcl_alias_friend", ``);

  const check = (name: string, body: string, inheriting = "") => {
    const files = [
      {filename: "zif_alias.intf.abap", contents: intf},
      {filename: "zcl_alias.clas.abap", contents: clas},
      {filename: "zcl_alias_friend.clas.abap", contents: friend}];
    if (name === "zcl_alias_friend") {
      files[2].contents = other(name, body);
    } else {
      files.push({filename: name + ".clas.abap", contents: other(name, body, inheriting)});
    }
    return runMulti(files).map(i => i.getMessage());
  };

  it("error, private method alias called from another class", () => {
    expect(check("zcl_alias_user", `    lo->run_priv( ).`)).to.deep.equal([`Method "run_priv" is private and cannot be accessed`]);
  });

  it("error, protected method alias called from another class", () => {
    expect(check("zcl_alias_user", `    lo->run_prot( ).`)).to.deep.equal([`Method "run_prot" is protected and cannot be accessed`]);
  });

  it("error, private static method alias called from another class", () => {
    expect(check("zcl_alias_user", `    zcl_alias=>stat_priv( ).`)).to.deep.equal([`Method "stat_priv" is private and cannot be accessed`]);
  });

  it("error, private attribute alias read from another class", () => {
    expect(check("zcl_alias_user", `    lv = lo->mv_priv.`)).to.deep.equal([`Attribute "mv_priv" is private and cannot be accessed`]);
  });

  it("error, private method alias called from a report", () => {
    const issues = runMulti([
      {filename: "zif_alias.intf.abap", contents: intf},
      {filename: "zcl_alias.clas.abap", contents: clas},
      {filename: "zcl_alias_friend.clas.abap", contents: friend},
      {filename: "zalias_report.prog.abap", contents: `REPORT zalias_report.
DATA lo TYPE REF TO zcl_alias.
CREATE OBJECT lo.
lo->run_priv( ).`}]).map(i => i.getMessage());
    expect(issues).to.deep.equal([`Method "run_priv" is private and cannot be accessed`]);
  });

  it("ok, public alias and interface component name from another class", () => {
    expect(check("zcl_alias_user", `    lo->run_pub( ).
    lo->zif_alias~run_priv( ).
    zcl_alias=>zif_alias~stat_priv( ).
    lv = lo->zif_alias~mv_priv.`)).to.deep.equal([]);
  });

  it("ok, protected method alias called from a subclass", () => {
    expect(check("zcl_alias_sub", `    run_prot( ).
    me->run_prot( ).`, "INHERITING FROM zcl_alias ")).to.deep.equal([]);
  });

  it("ok, private aliases used by a friend", () => {
    expect(check("zcl_alias_friend", `    lo->run_priv( ).
    lo->run_prot( ).
    zcl_alias=>stat_priv( ).
    lv = lo->mv_priv.`)).to.deep.equal([]);
  });
});

describe("syntax.ts, visibility in CALL METHOD", () => {
  const intf = `INTERFACE zif_callm PUBLIC.
  METHODS run_alias.
ENDINTERFACE.`;

  const clas = `CLASS zcl_callm DEFINITION PUBLIC CREATE PUBLIC GLOBAL FRIENDS zcl_callm_friend.
  PUBLIC SECTION.
    INTERFACES zif_callm.
    METHODS pub.
    METHODS own.
  PROTECTED SECTION.
    METHODS prot.
  PRIVATE SECTION.
    METHODS priv.
    CLASS-METHODS stat_priv.
    ALIASES priv_alias FOR zif_callm~run_alias.
ENDCLASS.

CLASS zcl_callm IMPLEMENTATION.
  METHOD pub.
  ENDMETHOD.
  METHOD own.
    DATA lo TYPE REF TO zcl_callm.
    CALL METHOD priv.
    CALL METHOD me->prot.
    CALL METHOD zcl_callm=>stat_priv.
    CREATE OBJECT lo.
    CALL METHOD lo->priv_alias.
  ENDMETHOD.
  METHOD prot.
  ENDMETHOD.
  METHOD priv.
  ENDMETHOD.
  METHOD stat_priv.
  ENDMETHOD.
  METHOD zif_callm~run_alias.
  ENDMETHOD.
ENDCLASS.`;

  const other = (name: string, body: string, inheriting = "") => `CLASS ${name} DEFINITION PUBLIC ${inheriting}CREATE PUBLIC.
  PUBLIC SECTION.
    METHODS run.
ENDCLASS.

CLASS ${name} IMPLEMENTATION.
  METHOD run.
    DATA lo TYPE REF TO zcl_callm.
    CREATE OBJECT lo.
${body}
  ENDMETHOD.
ENDCLASS.`;

  const check = (name: string, body: string, inheriting = "") => {
    const files = [
      {filename: "zif_callm.intf.abap", contents: intf},
      {filename: "zcl_callm.clas.abap", contents: clas},
      {filename: "zcl_callm_friend.clas.abap", contents: other("zcl_callm_friend", ``)}];
    if (name === "zcl_callm_friend") {
      files[2].contents = other(name, body);
    } else {
      files.push({filename: name + ".clas.abap", contents: other(name, body, inheriting)});
    }
    return runMulti(files).map(i => i.getMessage());
  };

  it("error, private method from another class", () => {
    expect(check("zcl_callm_user", `    CALL METHOD lo->priv.`)).to.deep.equal([`Method "priv" is private and cannot be accessed`]);
  });

  it("error, protected method from another class", () => {
    expect(check("zcl_callm_user", `    CALL METHOD lo->prot.`)).to.deep.equal([`Method "prot" is protected and cannot be accessed`]);
  });

  it("error, private static method from another class", () => {
    expect(check("zcl_callm_user", `    CALL METHOD zcl_callm=>stat_priv.`)).to.deep.equal([`Method "stat_priv" is private and cannot be accessed`]);
  });

  it("error, private method alias from another class", () => {
    expect(check("zcl_callm_user", `    CALL METHOD lo->priv_alias.`)).to.deep.equal([`Method "priv_alias" is private and cannot be accessed`]);
  });

  it("ok, public method and interface component name from another class", () => {
    expect(check("zcl_callm_user", `    CALL METHOD lo->pub.
    CALL METHOD lo->zif_callm~run_alias.`)).to.deep.equal([]);
  });

  it("ok, protected method from a subclass", () => {
    expect(check("zcl_callm_sub", `    CALL METHOD prot.
    CALL METHOD me->prot.`, "INHERITING FROM zcl_callm ")).to.deep.equal([]);
  });

  it("ok, private members from a friend", () => {
    expect(check("zcl_callm_friend", `    CALL METHOD lo->priv.
    CALL METHOD lo->prot.
    CALL METHOD zcl_callm=>stat_priv.
    CALL METHOD lo->priv_alias.`)).to.deep.equal([]);
  });
});

describe("syntax.ts, # of COND and SWITCH as the table of LOOP AT and LINES OF", () => {
  const prefix = `
DATA t TYPE STANDARD TABLE OF i WITH EMPTY KEY.
DATA x TYPE i.
DATA w TYPE i.
`;

  it("ok, LOOP AT COND #, inline work area", () => {
    const issues = runProgram(prefix + `LOOP AT COND #( WHEN x = 0 THEN t ) INTO DATA(u).
ENDLOOP.`);
    expect(issues.map(i => i.getMessage())).to.deep.equal([]);
  });

  it("ok, LOOP AT SWITCH #, typed work area", () => {
    const issues = runProgram(prefix + `LOOP AT SWITCH #( x WHEN 0 THEN t ) INTO w.
ENDLOOP.`);
    expect(issues.map(i => i.getMessage())).to.deep.equal([]);
  });

  it("ok, APPEND LINES OF COND #", () => {
    const issues = runProgram(prefix + `APPEND LINES OF COND #( WHEN x = 0 THEN t ELSE t ) TO t.`);
    expect(issues.map(i => i.getMessage())).to.deep.equal([]);
  });

  it("ok, INSERT LINES OF COND #", () => {
    const issues = runProgram(prefix + `INSERT LINES OF COND #( WHEN x = 0 THEN t ) INTO TABLE t.`);
    expect(issues.map(i => i.getMessage())).to.deep.equal([]);
  });

  it("error, APPEND LINES OF COND # with a first result that is not a table", () => {
    const issues = runProgram(prefix + `APPEND LINES OF COND #( WHEN x = 0 THEN 5 ) TO t.`);
    expect(issues.length).to.equal(1);
  });

  it("error, APPEND LINES OF VALUE #, no type for #", () => {
    const issues = runProgram(prefix + `APPEND LINES OF VALUE #( ( 1 ) ) TO t.`);
    expect(issues.length).to.equal(1);
  });

  it("error, LOOP AT VALUE #, no type for #", () => {
    const issues = runProgram(prefix + `LOOP AT VALUE #( ( 1 ) ) INTO w.
ENDLOOP.`);
    expect(issues.length).to.equal(1);
  });
});

describe("syntax.ts, table expressions in positions that are not result positions", () => {
  const prefix = `
TYPES ti_t TYPE STANDARD TABLE OF i WITH EMPTY KEY.
TYPES: BEGIN OF rt,
         k TYPE c LENGTH 3,
         t TYPE ti_t,
       END OF rt,
       BEGIN OF r,
         k TYPE c LENGTH 3,
         n TYPE i,
       END OF r.
DATA t TYPE STANDARD TABLE OF rt WITH EMPTY KEY.
DATA t2 TYPE STANDARD TABLE OF r WITH EMPTY KEY.
DATA s TYPE STANDARD TABLE OF string WITH EMPTY KEY.
DATA ti TYPE ti_t.
DATA c TYPE c LENGTH 2.
`;

  const errors: {[key: string]: string} = {
    "SORT t[ 2 ]-t DESCENDING.": "SORT, table expression not allowed as the table",
    "SORT t[ 2 ]-t.": "SORT, table expression not allowed as the table",
    "DELETE t[ 2 ]-t INDEX 1.": "DELETE, table expression not allowed as the table",
    "DELETE t[ 2 ]-t WHERE table_line = 1.": "DELETE, table expression not allowed as the table",
    "DELETE ADJACENT DUPLICATES FROM t[ 2 ]-t.": "DELETE, table expression not allowed as the table",
    "DELETE TABLE t[ 2 ]-t FROM 9.": "DELETE, table expression not allowed as the table",
    "MODIFY t[ 2 ]-t FROM 9 INDEX 1.": "MODIFY, table expression not allowed as the table",
    "MODIFY t[ 2 ]-t FROM 9 TRANSPORTING table_line WHERE table_line = 1.": "MODIFY, table expression not allowed as the table",
    "MODIFY TABLE t[ 2 ]-t FROM 9.": "MODIFY, table expression not allowed as the table",
    "c = s[ 1 ]+1(2).": "Offset/length cannot follow a table expression directly",
    "c = s[ 1 ](2).": "Offset/length cannot follow a table expression directly",
    "IF s[ 1 ]+1(1) = c. ENDIF.": "Offset/length cannot follow a table expression directly",
    "s[ 1 ]+1(1) = 'x'.": "Offset/length cannot follow a table expression directly",
    "ASSIGN t2[ 1 ]-k+1(1) TO FIELD-SYMBOL(<f>).": "ASSIGN, offset/length not possible after a table expression",
    "DATA(d) = REF #( t2[ 1 ]-k+1(1) ).": "REF, offset/length not possible after a table expression",
    "ASSIGN VALUE #( ti[ 1 ] ) TO FIELD-SYMBOL(<g>).": "ASSIGN, constructor operator VALUE not possible as memory area",
    "ASSIGN REF #( ti[ 1 ] ) TO FIELD-SYMBOL(<g>).": "ASSIGN, constructor operator REF not possible as memory area",
    "ASSIGN CONV i( ti[ 1 ] ) TO FIELD-SYMBOL(<g>).": "ASSIGN, constructor operator CONV not possible as memory area",
    "ASSIGN COND i( WHEN c = 1 THEN 2 ) TO FIELD-SYMBOL(<g>).": "ASSIGN, constructor operator COND not possible as memory area",
    "ASSIGN REDUCE i( INIT x = 0 FOR y IN ti NEXT x = x + y ) TO FIELD-SYMBOL(<g>).": "ASSIGN, constructor operator REDUCE not possible as memory area",
    "DATA(x) = VALUE i( ti[ 9 ] + 1 OPTIONAL ).": "OPTIONAL and DEFAULT require a table expression as the argument",
    "DATA(w) = VALUE i( ti[ 9 ] * 2 DEFAULT 5 ).": "OPTIONAL and DEFAULT require a table expression as the argument",
  };
  for (const abap of Object.keys(errors)) {
    it("error, " + abap, () => {
      const issues = runProgram(prefix + abap);
      expect(issues.map(i => i.getMessage())).to.deep.equal([errors[abap]]);
    });
  }

  const fine = [
    "c = t2[ 1 ]-k+1(2).",
    "c = t2[ 1 ]-k(2).",
    "t2[ 1 ]-k+1(1) = 'x'.",
    "ASSIGN t2[ 1 ]-k TO FIELD-SYMBOL(<h>).",
    "DATA(e) = REF #( t2[ 1 ]-k ).",
    "DATA(q) = REF #( ti[ 1 ] ).",
    "DATA(y) = VALUE i( ti[ 9 ] OPTIONAL ).",
    "DATA(z) = VALUE i( ti[ 9 ] DEFAULT 5 ).",
    "DATA(a) = VALUE #( t2[ 1 ]-k OPTIONAL ).",
    "DATA(b) = VALUE i( t2[ 1 ]-n DEFAULT 3 ).",
    "DATA(f) = VALUE r( t2[ k = 'A' ] OPTIONAL ).",
    "ASSIGN ti[ 1 ] TO FIELD-SYMBOL(<j>).",
    "ASSIGN COMPONENT 'K' OF STRUCTURE t2[ 1 ] TO FIELD-SYMBOL(<m>).",
    "DATA dref TYPE REF TO data.\nASSIGN CAST i( dref )->* TO FIELD-SYMBOL(<a>).",
    "CLEAR t[ 2 ]-t.",
    "SORT t2 BY k.",
    "DELETE t2 INDEX 1.",
    "MODIFY t2 FROM VALUE #( ) INDEX 1.",
  ];
  for (const abap of fine) {
    it("ok, " + abap, () => {
      const issues = runProgram(prefix + abap);
      expect(issues.map(i => i.getMessage())).to.deep.equal([]);
    });
  }
});
