import {expect} from "chai";
import * as Basic from "../../../src/abap/types/basic";
import {Registry} from "../../../src/registry";
import {TypedIdentifier, IdentifierMeta} from "../../../src/abap/types/_typed_identifier";
import {SyntaxLogic} from "../../../src/abap/5_syntax/syntax";
import {ABAPObject} from "../../../src/objects/_abap_object";
import {Position} from "../../../src/position";
import {MemoryFile} from "../../../src/files/memory_file";
import {TableAccessType} from "../../../src/abap/types/basic";
import {CheckSyntaxKey} from "../../../src/abap/5_syntax/_syntax_input";

function resolveVariable(abap: string, name: string): TypedIdentifier | undefined {
  const filename = "zfoobar.prog.abap";
  return runMulti([{filename: filename, contents: abap}], name);
}

function buildDatabaseTable(name: string, fields: {name: string, length: number}[]): string {
  const fieldDefinitions = fields.map((field, index) => `
      <DD03P>
       <TABNAME>${name}</TABNAME>
       <FIELDNAME>${field.name}</FIELDNAME>
       <POSITION>${(index + 1).toString().padStart(4, "0")}</POSITION>
       ${index === 0 ? "<KEYFLAG>X</KEYFLAG>" : ""}
       <ADMINFIELD>0</ADMINFIELD>
       <INTTYPE>C</INTTYPE>
       <INTLEN>${(field.length * 2).toString().padStart(6, "0")}</INTLEN>
       <DATATYPE>CHAR</DATATYPE>
       <LENG>${field.length.toString().padStart(6, "0")}</LENG>
       <MASK>  CHAR</MASK>
      </DD03P>`).join("");
  return `<?xml version="1.0" encoding="utf-8"?>
  <abapGit version="v1.0.0" serializer="LCL_OBJECT_TABL" serializer_version="v1.0.0">
   <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
    <asx:values>
     <DD02V>
      <TABNAME>${name}</TABNAME>
      <DDLANGUAGE>E</DDLANGUAGE>
      <TABCLASS>TRANSP</TABCLASS>
      <CONTFLAG>A</CONTFLAG>
     </DD02V>
     <DD09L>
      <TABNAME>${name}</TABNAME>
      <AS4LOCAL>A</AS4LOCAL>
      <TABKAT>0</TABKAT>
      <TABART>APPL0</TABART>
      <BUFALLOW>N</BUFALLOW>
     </DD09L>
     <DD03P_TABLE>${fieldDefinitions}
     </DD03P_TABLE>
    </asx:values>
   </asx:abap>
  </abapGit>`;
}

function runMulti(files: {filename: string, contents: string}[], name: string): TypedIdentifier | undefined {
  const reg = new Registry();
  for (const file of files.reverse()) {
    reg.addFile(new MemoryFile(file.filename, file.contents));
  }
  reg.parse();
//  console.dir(reg.findIssues());

  const obj = reg.getFirstObject() as ABAPObject;
  const filename = files[0].filename;
  const scope = new SyntaxLogic(reg, obj).run().spaghetti.lookupPosition(new Position(1, 1), filename);
  return scope?.findVariable(name);
}

function expectStructure(identifier: TypedIdentifier | undefined) {
  expect(identifier).to.not.equals(undefined);
  expect(identifier!.getType()).to.be.instanceof(Basic.StructureType);
  const tab = identifier!.getType() as Basic.StructureType;
  return tab.getComponents();
}

function expectString(identifier: TypedIdentifier | undefined) {
  expect(identifier).to.not.equals(undefined);
  expect(identifier!.getType()).to.be.instanceof(Basic.StringType);
}

function expectVoid(identifier: TypedIdentifier | undefined) {
  expect(identifier).to.not.equals(undefined);
  expect(identifier!.getType()).to.be.instanceof(Basic.VoidType);
}

function expectTable(identifier: TypedIdentifier | undefined) {
  expect(identifier).to.not.equals(undefined);
  expect(identifier!.getType()).to.be.instanceof(Basic.TableType);
  const tab = identifier!.getType() as Basic.TableType;
  return tab.getRowType();
}

function expectInteger(identifier: TypedIdentifier | undefined) {
  expect(identifier).to.not.equals(undefined);
  expect(identifier!.getType()).to.be.instanceof(Basic.IntegerType);
}

function expectCharacter(identifier: TypedIdentifier | undefined, length: number) {
  expect(identifier).to.not.equals(undefined);
  expect(identifier!.getType()).to.be.instanceof(Basic.CharacterType);
  const type = identifier!.getType() as Basic.CharacterType;
  expect(type.getLength()).to.equal(length);
}

function expectConstantString(identifier: TypedIdentifier | undefined, value: string | undefined) {
  expectString(identifier);
  expect(identifier!.getValue()).to.equal(value);
  expect(identifier!.getMeta()).to.include(IdentifierMeta.ReadOnly);
}

function expectConstantCharacter(identifier: TypedIdentifier | undefined, value: string, length: number) {
  expectCharacter(identifier, length);
  expect(identifier!.getValue()).to.equal(value);
  expect(identifier!.getMeta()).to.include(IdentifierMeta.ReadOnly);
}

/////////////////////////////////////

describe("Basic Types", () => {

  it("nothing", () => {
    const abap = "WRITE foobar.";
    const identifier = resolveVariable(abap, "sdf");
    expect(identifier).to.equals(undefined);
  });

  it("DATA TYPE string", () => {
    const abap = "DATA foo TYPE string.";
    const identifier = resolveVariable(abap, "foo");
    expectString(identifier);
  });

  it("RAP DATA declarations are voided", () => {
    const abap = `
DATA update_node TYPE TABLE FOR UPDATE ZDMO_R_RAPG_ProjectTP\\\\node.
DATA update_rapbo TYPE TABLE FOR UPDATE ZDMO_R_RAPG_ProjectTP\\\\Project.
DATA failed_root TYPE TABLE FOR FAILED EARLY ZDMO_R_RAPG_ProjectTP\\\\root.
DATA reported_root TYPE TABLE FOR REPORTED EARLY ZDMO_R_RAPG_ProjectTP\\\\root.
DATA action_result TYPE TABLE FOR ACTION RESULT ZDMO_R_RAPG_ProjectTP~run.
DATA update_node_line TYPE STRUCTURE FOR UPDATE ZDMO_R_RAPG_ProjectTP\\\\node .
DATA update_rapbo_line TYPE STRUCTURE FOR UPDATE ZDMO_R_RAPG_ProjectTP\\\\Project.`;
    expectVoid(resolveVariable(abap, "update_node"));
    expectVoid(resolveVariable(abap, "update_rapbo"));
    expectVoid(resolveVariable(abap, "failed_root"));
    expectVoid(resolveVariable(abap, "reported_root"));
    expectVoid(resolveVariable(abap, "action_result"));
    expectVoid(resolveVariable(abap, "update_node_line"));
    expectVoid(resolveVariable(abap, "update_rapbo_line"));
  });

  it("DATA TYPE c", () => {
    const abap = "DATA foo TYPE c.";
    const identifier = resolveVariable(abap, "foo");
    expectCharacter(identifier, 1);
  });

  it("DATA", () => {
    const abap = "DATA foo.";
    const identifier = resolveVariable(abap, "foo");
    expectCharacter(identifier, 1);
  });

  it("DATA TYPE i", () => {
    const abap = "DATA foo TYPE i.";
    const identifier = resolveVariable(abap, "foo");
    expectInteger(identifier);
  });

  it("DATA TYPE xstring", () => {
    const abap = "DATA foo TYPE xstring.";
    const identifier = resolveVariable(abap, "foo");
    expect(identifier).to.not.equal(undefined);
    expect(identifier!.getType()).to.be.instanceof(Basic.XStringType);
  });

  it("DATA TYPE d", () => {
    const abap = "DATA foo TYPE d.";
    const identifier = resolveVariable(abap, "foo");
    expect(identifier).to.not.equal(undefined);
    expect(identifier!.getType()).to.be.instanceof(Basic.DateType);
  });

  it("DATA TYPE t", () => {
    const abap = "DATA foo TYPE t.";
    const identifier = resolveVariable(abap, "foo");
    expect(identifier).to.not.equal(undefined);
    expect(identifier!.getType()).to.be.instanceof(Basic.TimeType);
  });

  it("DATA TYPE n", () => {
    const abap = "DATA foo TYPE n.";
    const identifier = resolveVariable(abap, "foo");
    expect(identifier).to.not.equal(undefined);
    expect(identifier!.getType()).to.be.instanceof(Basic.NumericType);
  });

  it("DATA TYPE x", () => {
    const abap = "DATA foo TYPE x.";
    const identifier = resolveVariable(abap, "foo");
    expect(identifier).to.not.equal(undefined);
    expect(identifier!.getType()).to.be.instanceof(Basic.HexType);
  });

  it("CONSTANTS TYPE string", () => {
    const abap = "CONSTANTS foo TYPE string VALUE 'sdf'.";
    const identifier = resolveVariable(abap, "foo");
    expectConstantString(identifier, "'sdf'");
  });

  it("CONSTANTS TYPE string IS INITIAL", () => {
    const abap = "CONSTANTS foo TYPE string VALUE IS INITIAL.";
    const identifier = resolveVariable(abap, "foo");
    expectConstantString(identifier, undefined);
  });

  it("CONSTANTS TYPE string VALUE moo", () => {
    const abap = "CONSTANTS moo TYPE string VALUE '2'.\n" +
    "CONSTANTS foo TYPE string VALUE moo.";
    const identifier = resolveVariable(abap, "foo");
    expectConstantString(identifier, "'2'");
  });

  it("CONSTANTS TYPE string, concatenation with text symbol", () => {
    const abap = "CONSTANTS foo TYPE string VALUE 'first ' & 'second'(w01).";
    const identifier = resolveVariable(abap, "foo");
    expectConstantString(identifier, "'first second'");
  });

  it("CONSTANTS only value", () => {
    const abap = "CONSTANTS moo VALUE 3.";
    const identifier = resolveVariable(abap, "moo");
    expectConstantCharacter(identifier, "3", 1);
  });

  it("DATA TYPE c, length 5", () => {
    const abap = "DATA foo TYPE c LENGTH 5.";
    const identifier = resolveVariable(abap, "foo");
    expectCharacter(identifier, 5);
  });

  it("DATA TYPE c, text length", () => {
    const abap = "DATA foo TYPE c LENGTH '5'.";
    const identifier = resolveVariable(abap, "foo");
    expectCharacter(identifier, 5);
  });

  it("DATA TYPE c, text length", () => {
    const abap = "DATA foo TYPE c LENGTH `5`.";
    const identifier = resolveVariable(abap, "foo");
    expectCharacter(identifier, 5);
  });

  it("DATA TYPE c, +5", () => {
    const abap = "DATA foo TYPE c LENGTH +5.";
    const identifier = resolveVariable(abap, "foo");
    expectCharacter(identifier, 5);
  });

  it("DATA TYPE c", () => {
    const abap =
      "CONSTANTS len TYPE i VALUE 5.\n" +
      "DATA foo TYPE c LENGTH len.";
    const identifier = resolveVariable(abap, "foo");
    expectCharacter(identifier, 5);
  });

  it("DATA TYPE c, pre, 5", () => {
    const abap = "DATA foo(5) TYPE c.";
    const identifier = resolveVariable(abap, "foo");
    expectCharacter(identifier, 5);
  });

  it("table, string", () => {
    const abap = "DATA tab TYPE STANDARD TABLE OF string.";
    const identifier = resolveVariable(abap, "tab");
    const rowType = expectTable(identifier);
    expect(rowType).to.be.instanceOf(Basic.StringType);
  });

  it("table, integer", () => {
    const abap = "DATA tab TYPE STANDARD TABLE OF i.";
    const identifier = resolveVariable(abap, "tab");
    const rowType = expectTable(identifier);
    expect(rowType).to.be.instanceOf(Basic.IntegerType);
  });

  it("data with defined type", () => {
    const abap =
      "TYPES typ TYPE i.\n" +
      "DATA foo TYPE typ.";
    const identifier = resolveVariable(abap, "foo");
    expectInteger(identifier);
  });

  it("DATA structured table", () => {
    const abap = `
      TYPES: BEGIN OF foo1,
               field TYPE i,
             END OF foo1.
      DATA tab TYPE STANDARD TABLE OF foo1 WITH EMPTY KEY.`;
    const type = resolveVariable(abap, "tab");
    const rowType = expectTable(type);
    expect(rowType).to.be.instanceof(Basic.StructureType);
    const stru = rowType as Basic.StructureType;
    const components = stru.getComponents();
    expect(components.length).to.equal(1);
    expect(components[0].name).to.equal("field");
  });

  it("ref to object", () => {
    const abap = `
    CLASS lcl_class DEFINITION.
    ENDCLASS.
    CLASS lcl_class IMPLEMENTATION.
    ENDCLASS.
    DATA lo_class TYPE REF TO lcl_class.`;
    const type = resolveVariable(abap, "lo_class");
    expect(type).to.not.equal(undefined);
    expect(type!.getType()).to.be.instanceof(Basic.ObjectReferenceType);
  });

  it("ref to object, unknown", () => {
    const abap = `
    DATA lo_class TYPE REF TO lcl_sdfsdsdf.`;
    const type = resolveVariable(abap, "lo_class");
    expect(type).to.not.equal(undefined);
    expect(type!.getType()).to.be.instanceof(Basic.UnknownType);
  });

  it("table of unknown row type, containsUnknown", () => {
    const abap = `DATA gt_set TYPE STANDARD TABLE OF zunknown_set WITH DEFAULT KEY.`;
    const type = resolveVariable(abap, "gt_set")?.getType();
    expect(type).to.be.instanceof(Basic.TableType);
    expect(type!.containsUnknown()).to.equal(true);
    expect(type!.containsVoid()).to.equal(false);
    expect(() => type!.toABAP()).to.throw("ZUNKNOWN_SET");
  });

  it("ref to interface", () => {
    const abap = `
    INTERFACE lif_foo.
    ENDINTERFACE.
    DATA li_intf TYPE REF TO lif_foo.`;
    const type = resolveVariable(abap, "li_intf");
    expect(type).to.not.equal(undefined);
    expect(type!.getType()).to.be.instanceof(Basic.ObjectReferenceType);
  });

  it("ref to global class", () => {
    const clas = `
      CLASS zcl_global DEFINITION PUBLIC.
      ENDCLASS.
      CLASS zcl_global IMPLEMENTATION.
      ENDCLASS.`;
    const prog = `DATA lo_class TYPE REF TO zcl_global.`;
    const type = runMulti(
      [{filename: "zcl_global.clas.abap", contents: clas},
        {filename: "zfoobar.prog.abap", contents: prog}],
      "lo_class");
    expect(type).to.not.equal(undefined);
    expect(type!.getType()).to.be.instanceof(Basic.ObjectReferenceType);
  });

  it("DATA abap_bool", () => {
    const abap = "DATA foo TYPE abap_bool.";
    const identifier = resolveVariable(abap, "foo");
    expectCharacter(identifier, 1);
  });

  it("DDIC data element", () => {
    const dtel = `
<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_DTEL" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD04V>
    <ROLLNAME>ZDDIC</ROLLNAME>
    <DDLANGUAGE>E</DDLANGUAGE>
    <DATATYPE>CHAR</DATATYPE>
    <LENG>000002</LENG>
    <OUTPUTLEN>000002</OUTPUTLEN>
   </DD04V>
  </asx:values>
 </asx:abap>
</abapGit>`;
    const prog = `DATA foo TYPE zddic.`;
    const type = runMulti(
      [{filename: "zddic.dtel.xml", contents: dtel},
        {filename: "zfoobar.prog.abap", contents: prog}],
      "foo");
    expectCharacter(type, 2);
  });

  it("structured DATA, BEGIN OF", () => {
    const abap = `
    DATA: BEGIN OF foo,
      bar TYPE i,
    END OF foo.`;

    const identifier = resolveVariable(abap, "foo");
    const components = expectStructure(identifier);
    expect(components.length).to.equal(1);
    expect(components[0].name).to.equal("bar");
  });

  it("structured CONSTANTS, BEGIN OF", () => {
    const abap = `
    CONSTANTS:
      BEGIN OF bar,
        foo TYPE c LENGTH 1 VALUE 'a',
      END OF bar.`;

    const identifier = resolveVariable(abap, "bar");
    const components = expectStructure(identifier);
    expect(components.length).to.equal(1);
    expect(components[0].name).to.equal("foo");
  });

  it("structured CONSTANTS, BEGIN OF, nested", () => {
    const abap = `
    CONSTANTS:
      BEGIN OF bar,
        BEGIN OF loo,
          foo TYPE c LENGTH 1 VALUE 'a',
        END OF loo,
      END OF bar.`;

    const identifier = resolveVariable(abap, "bar");
    const components = expectStructure(identifier);
    expect(components.length).to.equal(1);
    expect(components[0].name).to.equal("loo");
  });

  it("structured DATA, BEGIN OF, nested", () => {
    const abap = `
    DATA:
      BEGIN OF foo,
        BEGIN OF bar,
          f TYPE string,
        END OF bar,
      END OF foo.`;

    const identifier = resolveVariable(abap, "foo");
    const components = expectStructure(identifier);
    expect(components.length).to.equal(1);
    expect(components[0].name).to.equal("bar");
  });

  it("Basic void", () => {
    const abap = "DATA foo TYPE void_type.";
    const identifier = resolveVariable(abap, "foo");
    expectVoid(identifier);
  });

  it("Basic void, LIKE LINE OF", () => {
    const abap = `
DATA: lt_keys TYPE void_something,
      ls_key  LIKE LINE OF lt_keys.`;
    const identifier = resolveVariable(abap, "ls_key");
    expectVoid(identifier);
  });

  it("LIKE LINE OF, error", () => {
    const abap = `
DATA: lt_keys TYPE i,
      ls_key  LIKE LINE OF lt_keys.`;  // "i" not a table type
    const identifier = resolveVariable(abap, "ls_key");
    expect(identifier?.getType()).to.be.instanceof(Basic.UnknownType);
  });

  it("LIKE LINE OF, i", () => {
    const abap = `
DATA: lt_keys TYPE STANDARD TABLE OF i,
      ls_key  LIKE LINE OF lt_keys.`;
    const identifier = resolveVariable(abap, "ls_key");
    expect(identifier?.getType()).to.be.instanceof(Basic.IntegerType);
  });

  it("LIKE, i", () => {
    const abap = `
DATA: lv_i TYPE i,
      lv_foo LIKE lv_i.`;
    const identifier = resolveVariable(abap, "lv_foo");
    expect(identifier?.getType()).to.be.instanceof(Basic.IntegerType);
  });

  it("LIKE, becomes void in a PROG", () => {
    const abap = `DATA lv_foo LIKE sdfsdsdfsdf.`;
    const identifier = resolveVariable(abap, "lv_foo");
    expect(identifier?.getType()).to.be.instanceof(Basic.VoidType);
  });

  it("basic field symbol", () => {
    const abap = `FIELD-SYMBOLS <foo> TYPE i.`;
    const identifier = resolveVariable(abap, "<foo>");
    expect(identifier?.getType()).to.be.instanceof(Basic.IntegerType);
  });

  it("basic PARAMETER", () => {
    const abap = `PARAMETERS p_max TYPE i OBLIGATORY DEFAULT 100.`;
    const identifier = resolveVariable(abap, "p_max");
    expect(identifier?.getType()).to.be.instanceof(Basic.IntegerType);
  });

  it("PARAMETER, TYPE c LENGTH", () => {
    const abap = `PARAMETERS p_c TYPE c LENGTH 3.`;
    const type = resolveVariable(abap, "p_c")?.getType();
    expect(type).to.be.instanceof(Basic.CharacterType);
    expect((type as Basic.CharacterType).getLength()).to.equal(3);
  });

  it("PARAMETER, TYPE n LENGTH", () => {
    const abap = `PARAMETERS p_n TYPE n LENGTH 4.`;
    const type = resolveVariable(abap, "p_n")?.getType();
    expect(type).to.be.instanceof(Basic.NumericType);
    expect((type as Basic.NumericType).getLength()).to.equal(4);
  });

  it("PARAMETER, TYPE p LENGTH DECIMALS", () => {
    const abap = `PARAMETERS p_p TYPE p LENGTH 8 DECIMALS 2.`;
    const type = resolveVariable(abap, "p_p")?.getType();
    expect(type).to.be.instanceof(Basic.PackedType);
    expect((type as Basic.PackedType).getLength()).to.equal(8);
    expect((type as Basic.PackedType).getDecimals()).to.equal(2);
  });

  it("PARAMETER, LENGTH before TYPE", () => {
    const abap = `PARAMETERS p_c LENGTH 5 TYPE c.`;
    const type = resolveVariable(abap, "p_c")?.getType();
    expect(type).to.be.instanceof(Basic.CharacterType);
    expect((type as Basic.CharacterType).getLength()).to.equal(5);
  });

  it("PARAMETER, LENGTH without TYPE", () => {
    const abap = `PARAMETERS p_c LENGTH 6.`;
    const type = resolveVariable(abap, "p_c")?.getType();
    expect(type).to.be.instanceof(Basic.CharacterType);
    expect((type as Basic.CharacterType).getLength()).to.equal(6);
  });

  it("PARAMETER, VISIBLE LENGTH is not the field length", () => {
    const abap = `PARAMETERS p_c TYPE c LENGTH 10 AS LISTBOX VISIBLE LENGTH 18.`;
    const type = resolveVariable(abap, "p_c")?.getType();
    expect(type).to.be.instanceof(Basic.CharacterType);
    expect((type as Basic.CharacterType).getLength()).to.equal(10);
  });

  it("PARAMETER, only VISIBLE LENGTH", () => {
    const abap = `PARAMETERS p_c TYPE c AS LISTBOX VISIBLE LENGTH 18.`;
    const type = resolveVariable(abap, "p_c")?.getType();
    expect(type).to.be.instanceof(Basic.CharacterType);
    expect((type as Basic.CharacterType).getLength()).to.equal(1);
  });

  it("PARAMETER, LENGTH as quoted constant", () => {
    const abap = `PARAMETERS p_c TYPE c LENGTH '7'.`;
    const type = resolveVariable(abap, "p_c")?.getType();
    expect(type).to.be.instanceof(Basic.CharacterType);
    expect((type as Basic.CharacterType).getLength()).to.equal(7);
  });

  it("PARAMETER, TYPE p DECIMALS without LENGTH", () => {
    const abap = `PARAMETERS p_p TYPE p DECIMALS 3.`;
    const type = resolveVariable(abap, "p_p")?.getType();
    expect(type).to.be.instanceof(Basic.PackedType);
    expect((type as Basic.PackedType).getLength()).to.equal(8);
    expect((type as Basic.PackedType).getDecimals()).to.equal(3);
  });

  it("DATA, TYPE p DECIMALS without LENGTH", () => {
    const abap = `DATA d_p TYPE p DECIMALS 3.`;
    const type = resolveVariable(abap, "d_p")?.getType();
    expect(type).to.be.instanceof(Basic.PackedType);
    expect((type as Basic.PackedType).getLength()).to.equal(8);
    expect((type as Basic.PackedType).getDecimals()).to.equal(3);
  });

  it("PARAMETER, issue 4347, PARAMETERS typed like DATA", () => {
    const abap = `
PARAMETERS p_c TYPE c LENGTH 3.
PARAMETERS p_n TYPE n LENGTH 4.
PARAMETERS p_p TYPE p LENGTH 8 DECIMALS 2.
PARAMETERS p_x(3) TYPE c.
DATA d_c TYPE c LENGTH 3.
DATA d_p TYPE p LENGTH 8 DECIMALS 2.`;
    const expected: {[name: string]: string} = {
      p_c: "c LENGTH 3", p_n: "n LENGTH 4", p_p: "p LENGTH 8 DECIMALS 2",
      p_x: "c LENGTH 3", d_c: "c LENGTH 3", d_p: "p LENGTH 8 DECIMALS 2"};
    for (const name of Object.keys(expected)) {
      const type = resolveVariable(abap, name)?.getType();
      expect(type?.toABAP(), name).to.equal(expected[name]);
    }
  });

  it("PARAMETER, (len) form", () => {
    const abap = `PARAMETERS p_x(3) TYPE c.`;
    const type = resolveVariable(abap, "p_x")?.getType();
    expect(type).to.be.instanceof(Basic.CharacterType);
    expect((type as Basic.CharacterType).getLength()).to.equal(3);
  });

  it("basic FORM", () => {
    const abap = `FORM select CHANGING import TYPE i.
ENDFORM.`;
    const identifier = resolveVariable(abap, "import");
    expect(identifier?.getType()).to.be.instanceof(Basic.IntegerType);
  });

  it("FORM, ref to unknown", () => {
    const abap = `FORM output_integer USING io_value TYPE REF TO zcl_abappgp_integer.
ENDFORM.`;
    const identifier = resolveVariable(abap, "io_value");
    expect(identifier?.getType()).to.be.instanceof(Basic.UnknownType);
  });

  it("reference type defined in local class", () => {
    const abap = `CLASS lcl_foo DEFINITION.
  PUBLIC SECTION.
    TYPES: ty_foo TYPE i.
ENDCLASS.
DATA foobar TYPE lcl_foo=>ty_foo.`;
    const identifier = resolveVariable(abap, "foobar");
    expect(identifier?.getType()).to.be.instanceof(Basic.IntegerType);
  });

  it("reference type defined in local interface", () => {
    const abap = `INTERFACE lif_foo.
  TYPES: ty_foo TYPE i.
ENDINTERFACE.
DATA foobar TYPE lif_foo=>ty_foo.`;
    const identifier = resolveVariable(abap, "foobar");
    expect(identifier?.getType()).to.be.instanceof(Basic.IntegerType);
  });

  it("Something sub of void should be void", () => {
    const abap = `DATA lt_components TYPE cl_abap_structdescr=>component_table.`;
    const identifier = resolveVariable(abap, "lt_components");
    expect(identifier?.getType()).to.be.instanceof(Basic.VoidType);
  });

  it("void object reference", () => {
    const abap = `DATA lo_table TYPE REF TO cl_abap_tabledescr.`;
    const identifier = resolveVariable(abap, "lo_table");
    expect(identifier?.getType()).to.be.instanceof(Basic.VoidType);
  });

  it("object reference, interface, error expected", () => {
    const abap = `DATA: mi_ixml TYPE REF TO zif_ixml.`;
    const identifier = resolveVariable(abap, "mi_ixml");
    expect(identifier?.getType()).to.be.instanceof(Basic.UnknownType);
  });

  it("reference like defined in local class", () => {
    const abap = `CLASS lcl_foo DEFINITION.
  PUBLIC SECTION.
    DATA: foo TYPE i.
ENDCLASS.
DATA foobar LIKE lcl_foo=>foo.`;
    const identifier = resolveVariable(abap, "foobar");
    expect(identifier?.getType()).to.be.instanceof(Basic.IntegerType);
  });

  it("data type table of void structure", () => {
    const abap = `
      TYPES ty_structures_tt TYPE STANDARD TABLE OF sstruc WITH NON-UNIQUE DEFAULT KEY.
      DATA foo TYPE ty_structures_tt.`;
    const identifier = resolveVariable(abap, "foo");
    expect(identifier?.getType()).to.be.instanceof(Basic.TableType);
  });

  it("TYPE TABLE OF REF TO", () => {
    const abap = `
CLASS lcl_foo DEFINITION.
ENDCLASS.
CLASS lcl_foo IMPLEMENTATION.
ENDCLASS.
DATA lt_nodes TYPE TABLE OF REF TO lcl_foo.`;
    const identifier = resolveVariable(abap, "lt_nodes");
    expect(identifier).to.not.equal(undefined);
    expect(identifier!.getType()).to.be.instanceof(Basic.TableType);
  });

  it("basic SELECT-OPTIONS", () => {
    const abap = `
TABLES: rsdswhere.
SELECT-OPTIONS s_dyn FOR rsdswhere-line.`;
    const identifier = resolveVariable(abap, "s_dyn");
    expect(identifier).to.not.equal(undefined);
    expect(identifier!.getType()).to.be.instanceof(Basic.TableType);
    const rowType = (identifier!.getType() as Basic.TableType).getRowType();
    expect(rowType).to.be.instanceof(Basic.StructureType);
  });

  it("LIKE LINE OF sub field", () => {
    const abap = `
TYPES: BEGIN OF ty_struc,
         piecelist TYPE STANDARD TABLE OF i WITH DEFAULT KEY,
       END OF ty_struc.
DATA: ls_struc TYPE ty_struc,
      lv_bar   LIKE LINE OF ls_struc-piecelist.`;
    const identifier = resolveVariable(abap, "lv_bar");
    expect(identifier).to.not.equal(undefined);
    expect(identifier?.getType()).to.be.instanceof(Basic.IntegerType);
  });

  it("ms_metadata", () => {
    const abap = `DATA ms_metadata TYPE zif_abapgit_definitions=>ty_metadata.`;
    const identifier = resolveVariable(abap, "ms_metadata");
    expect(identifier).to.not.equal(undefined);
    expect(identifier?.getType()).to.be.instanceof(Basic.UnknownType);
  });

  it("LIKE sy", () => {
    const abap = `DATA sdf LIKE sy.`;
    const identifier = resolveVariable(abap, "sdf");
    expect(identifier).to.not.equal(undefined);
    expect(identifier?.getType()).to.be.instanceof(Basic.StructureType);
  });

  it("nested", () => {
    const abap = `TYPES: BEGIN OF ty_type1,
  type1 TYPE i,
END OF ty_type1.
TYPES: BEGIN OF ty_type2,
  type2 TYPE ty_type1,
END OF ty_type2.
DATA foo TYPE ty_type2-type2-type1.`;
    const identifier = resolveVariable(abap, "foo");
    expect(identifier).to.not.equal(undefined);
    expect(identifier?.getType()).to.be.instanceof(Basic.IntegerType);
  });

  it("nested, with interface", () => {
    const abap = `INTERFACE lif_interface.
  TYPES: BEGIN OF ty_type1,
           type1 TYPE i,
         END OF ty_type1.
  TYPES: BEGIN OF ty_type2,
           type2 TYPE ty_type1,
         END OF ty_type2.
ENDINTERFACE.
DATA foo TYPE lif_interface=>ty_type2-type2-type1.`;
    const identifier = resolveVariable(abap, "foo");
    expect(identifier).to.not.equal(undefined);
    expect(identifier?.getType()).to.be.instanceof(Basic.IntegerType);
  });

  it("expect void", () => {
    const abap = `DATA lv_button1 TYPE svalbutton-buttontext.`;
    const identifier = resolveVariable(abap, "lv_button1");
    expect(identifier).to.not.equal(undefined);
    expect(identifier?.getType()).to.be.instanceof(Basic.VoidType);
  });

  it("LIKE STANDARD TABLE", () => {
    const abap = `
      DATA boo TYPE i.
      DATA foo LIKE STANDARD TABLE OF boo.`;
    const identifier = resolveVariable(abap, "foo");
    expect(identifier).to.not.equal(undefined);
    expect(identifier?.getType()).to.be.instanceof(Basic.TableType);
    const row = (identifier!.getType() as Basic.TableType).getRowType();
    expect(row).to.be.instanceof(Basic.IntegerType);
  });

  it("TYPE RANGE OF", () => {
    const abap = `DATA lt_range TYPE RANGE OF devclass.`;
    const identifier = resolveVariable(abap, "lt_range");
    expect(identifier).to.not.equal(undefined);
    expect(identifier?.getType()).to.be.instanceof(Basic.TableType);
  });

  it("Field symbol TYPE LINE OF", () => {
    const abap = `
    TYPES: ty_foo TYPE STANDARD TABLE OF i.
    FIELD-SYMBOLS <bar> TYPE LINE OF ty_foo.`;
    const identifier = resolveVariable(abap, "<bar>");
    expect(identifier).to.not.equal(undefined);
    expect(identifier?.getType()).to.be.instanceof(Basic.IntegerType);
  });

  it("LIKE from super class", () => {
    const abap = `
CLASS lcl_super DEFINITION.
  PUBLIC SECTION.
    DATA: foo TYPE i.
ENDCLASS.
CLASS lcl_super IMPLEMENTATION.
ENDCLASS.

CLASS lcl_sub DEFINITION INHERITING FROM lcl_super.
  PUBLIC SECTION.
    DATA: bar LIKE foo.
ENDCLASS.
CLASS lcl_sub IMPLEMENTATION.
ENDCLASS.

DATA moo LIKE lcl_sub=>bar.`;
    const identifier = resolveVariable(abap, "moo");
    expect(identifier).to.not.equal(undefined);
    expect(identifier?.getType()).to.be.instanceof(Basic.IntegerType);
  });

  it("LIKE, internal class definition", () => {
    const abap = `
CLASS lcl_sub DEFINITION.
  PUBLIC SECTION.
    DATA foo TYPE i.
    DATA bar LIKE foo.
ENDCLASS.
CLASS lcl_sub IMPLEMENTATION.
ENDCLASS.

DATA moo LIKE lcl_sub=>bar.`;
    const identifier = resolveVariable(abap, "moo");
    expect(identifier).to.not.equal(undefined);
    expect(identifier?.getType()).to.be.instanceof(Basic.IntegerType);
  });

  it("TYPE from super class", () => {
    const abap = `
  CLASS lcl_super DEFINITION.
    PUBLIC SECTION.
      TYPES: ty_foo TYPE i.
  ENDCLASS.
  CLASS lcl_super IMPLEMENTATION.
  ENDCLASS.

  CLASS lcl_sub DEFINITION INHERITING FROM lcl_super.
    PUBLIC SECTION.
      DATA: bar TYPE ty_foo.
  ENDCLASS.
  CLASS lcl_sub IMPLEMENTATION.
  ENDCLASS.

  DATA moo LIKE lcl_sub=>bar.`;
    const identifier = resolveVariable(abap, "moo");
    expect(identifier).to.not.equal(undefined);
    expect(identifier?.getType()).to.be.instanceof(Basic.IntegerType);
  });

  it("TYPE from super super class", () => {
    const abap = `
CLASS lcl_supersuper DEFINITION.
  PUBLIC SECTION.
    TYPES: ty_foo TYPE i.
ENDCLASS.
CLASS lcl_supersuper IMPLEMENTATION.
ENDCLASS.

CLASS lcl_super DEFINITION INHERITING FROM lcl_supersuper.
ENDCLASS.
CLASS lcl_super IMPLEMENTATION.
ENDCLASS.

CLASS lcl_sub DEFINITION INHERITING FROM lcl_super.
  PUBLIC SECTION.
    DATA: bar TYPE ty_foo.
ENDCLASS.
CLASS lcl_sub IMPLEMENTATION.
ENDCLASS.

DATA moo LIKE lcl_sub=>bar.`;
    const identifier = resolveVariable(abap, "moo");
    expect(identifier).to.not.equal(undefined);
    expect(identifier?.getType()).to.be.instanceof(Basic.IntegerType);
  });

  it("TYPE REF TO data", () => {
    const abap = `
TYPES:
  BEGIN OF ty_named_collection,
    name TYPE string,
  END OF ty_named_collection.
DATA lr_collection TYPE REF TO ty_named_collection.`;
    const identifier = resolveVariable(abap, "lr_collection");
    expect(identifier).to.not.equal(undefined);
    expect(identifier?.getType()).to.be.instanceof(Basic.DataReference);
  });

  it("SELECTION-SCREEN TITLE", () => {
    const abap = `
  SELECTION-SCREEN BEGIN OF SCREEN 1002 TITLE s_title.
  SELECTION-SCREEN END OF SCREEN 1002.
  s_title = 'abc'.`;
    const identifier = resolveVariable(abap, "s_title");
    expect(identifier).to.not.equal(undefined);
    expect(identifier?.getType()).to.be.instanceof(Basic.CharacterType);
  });

  it("LIKE LINE OF lo_node->", () => {
    const abap = `
CLASS lcl_node DEFINITION.
  PUBLIC SECTION.
    DATA: mt_edges TYPE STANDARD TABLE OF i.
ENDCLASS.
CLASS lcl_node IMPLEMENTATION.
ENDCLASS.
DATA: lo_node TYPE REF TO lcl_node,
      lv_edge LIKE LINE OF lo_node->mt_edges.`;
    const identifier = resolveVariable(abap, "lv_edge");
    expect(identifier).to.not.equal(undefined);
    expect(identifier?.getType()).to.be.instanceof(Basic.IntegerType);
  });

  it("LIKE LINE OF lo_node->, but void", () => {
    const abap = `
DATA: lo_node TYPE REF TO cl_void,
      lv_edge LIKE LINE OF lo_node->mt_edges.`;
    const identifier = resolveVariable(abap, "lv_edge");
    expect(identifier).to.not.equal(undefined);
    expect(identifier?.getType()).to.be.instanceof(Basic.VoidType);
  });

  it("INTERFACE DEFERRED", () => {
    const abap = `
INTERFACE lif_foo DEFERRED.
DATA foo TYPE REF TO lif_foo.
INTERFACE lif_foo.
ENDINTERFACE.`;
    const identifier = resolveVariable(abap, "foo");
    expect(identifier).to.not.equal(undefined);
    expect(identifier?.getType()).to.be.instanceof(Basic.ObjectReferenceType);
  });

  it("CLASS DEFERRED", () => {
    const abap = `
CLASS lcl_bar DEFINITION DEFERRED.
DATA bar TYPE REF TO lcl_bar.
CLASS lcl_bar DEFINITION.
ENDCLASS.
CLASS lcl_bar IMPLEMENTATION.
ENDCLASS.`;
    const identifier = resolveVariable(abap, "bar");
    expect(identifier).to.not.equal(undefined);
    expect(identifier?.getType()).to.be.instanceof(Basic.ObjectReferenceType);
  });

  it("LIKE LINE OF should inherit the void name, 1", () => {
    const abap = `
    DATA lt_stab TYPE abap_trans_srcbind_tab.
    FIELD-SYMBOLS <ls_stab> LIKE LINE OF lt_stab.`;
    const identifier = resolveVariable(abap, "<ls_stab>");
    expect(identifier).to.not.equal(undefined);
    const type = identifier?.getType();
    expect(type).to.be.instanceof(Basic.VoidType);
    expect((type as Basic.VoidType).getVoided()?.toLowerCase()).to.equal("abap_trans_srcbind_tab");
  });

  it("LIKE LINE OF should inherit the void name, 2", () => {
    const abap = `
    DATA lo_zip TYPE REF TO cl_abap_zip.
    FIELD-SYMBOLS <ls_zipfile> LIKE LINE OF lo_zip->files.`;
    const identifier = resolveVariable(abap, "<ls_zipfile>");
    expect(identifier).to.not.equal(undefined);
    const type = identifier?.getType();
    expect(type).to.be.instanceof(Basic.VoidType);
    expect((type as Basic.VoidType).getVoided()?.toLowerCase()).to.equal("cl_abap_zip");
  });

  it("Packed, default length", () => {
    const abap = `
    DATA foo TYPE p.`;
    const identifier = resolveVariable(abap, "foo");
    expect(identifier).to.not.equal(undefined);
    const type = identifier?.getType();
    expect(type).to.be.instanceof(Basic.PackedType);
    const p = type as Basic.PackedType;
    expect(p.getLength()).to.equal(8);
    expect(p.getDecimals()).to.equal(0);
  });

  it("Packed, 2", () => {
    const abap = `
    DATA foo TYPE p LENGTH 5.`;
    const identifier = resolveVariable(abap, "foo");
    expect(identifier).to.not.equal(undefined);
    const type = identifier?.getType();
    expect(type).to.be.instanceof(Basic.PackedType);
    const p = type as Basic.PackedType;
    expect(p.getLength()).to.equal(5);
    expect(p.getDecimals()).to.equal(0);
  });

  it("Packed, 3", () => {
    const abap = `
    DATA foo TYPE p LENGTH 5 DECIMALS 2.`;
    const identifier = resolveVariable(abap, "foo");
    expect(identifier).to.not.equal(undefined);
    const type = identifier?.getType();
    expect(type).to.be.instanceof(Basic.PackedType);
    const p = type as Basic.PackedType;
    expect(p.getLength()).to.equal(5);
    expect(p.getDecimals()).to.equal(2);
  });

  it("TYPE sy-index", () => {
    const abap = `
    DATA foo TYPE sy-index.`;
    const identifier = resolveVariable(abap, "foo");
    expect(identifier).to.not.equal(undefined);
    const type = identifier?.getType();
    expect(type).to.be.instanceof(Basic.IntegerType);
  });

  it("DATA foo TYPE REF TO object.", () => {
    const abap = `
    DATA foo TYPE REF TO object.`;
    const identifier = resolveVariable(abap, "foo");
    expect(identifier).to.not.equal(undefined);
    const type = identifier?.getType();
    expect(type).to.be.instanceof(Basic.GenericObjectReferenceType);
    expect(type?.isGeneric()).to.equal(false);
  });

  it("DATA foo TYPE REF TO data.", () => {
    const abap = `
    DATA foo TYPE REF TO data.`;
    const identifier = resolveVariable(abap, "foo");
    expect(identifier).to.not.equal(undefined);
    const type = identifier?.getType();
    expect(type).to.be.instanceof(Basic.DataReference);
    expect(type?.isGeneric()).to.equal(false);
  });

  it("sy-datum", () => {
    const abap = `
    DATA foo TYPE sy-datum.`;
    const identifier = resolveVariable(abap, "foo");
    expect(identifier).to.not.equal(undefined);
    const type = identifier?.getType();
    expect(type).to.be.instanceof(Basic.DateType);
  });

  it("sy-uzeit", () => {
    const abap = `DATA foo TYPE sy-uzeit.`;
    const identifier = resolveVariable(abap, "foo");
    expect(identifier).to.not.equal(undefined);
    const type = identifier?.getType();
    expect(type).to.be.instanceof(Basic.TimeType);
  });

  it("TYPE STANDARD TABLE", () => {
    const abap = `FIELD-SYMBOLS: <lt_itab> TYPE STANDARD TABLE.`;
    const identifier = resolveVariable(abap, "<lt_itab>");
    expect(identifier).to.not.equal(undefined);
    const type = identifier?.getType();
    expect(type).to.be.instanceof(Basic.TableType);
  });

  it("Inline DATA definition", () => {
    const abap = `DATA(lo_instance) = cl_oo_factory=>create_instance( ).`;
    const identifier = resolveVariable(abap, "lo_instance");
    expect(identifier).to.not.equal(undefined);
    const type = identifier?.getType();
    expect(type).to.be.instanceof(Basic.VoidType);
  });

  it("Inline DATA definition", () => {
    const abap = `DATA(foobar) = 2.`;
    const identifier = resolveVariable(abap, "foobar");
    expect(identifier).to.not.equal(undefined);
    expect(identifier?.getType()).to.be.instanceof(Basic.IntegerType);
  });

  it("Inline DATA definition, text literal with a doubled quote", () => {
    const abap = `DATA(foobar) = 'it''s'.`;
    expectCharacter(resolveVariable(abap, "foobar"), 4);
  });

  it("Inline DATA definition, empty text literal", () => {
    const abap = `DATA(foobar) = ''.`;
    expectCharacter(resolveVariable(abap, "foobar"), 1);
  });

  it("Inline DATA definition, text literals joined with the literal operator", () => {
    const abap = `DATA(foobar) = 'ab ' & 'c'.`;
    expectCharacter(resolveVariable(abap, "foobar"), 4);
  });

  it("Inline DATA definition, empty text literals joined with the literal operator", () => {
    const abap = `DATA(foobar) = '' & 'a' & ''.`;
    expectCharacter(resolveVariable(abap, "foobar"), 1);
  });

  it("Inline DATA definition, packed arithmetic defaults to P(8,0)", () => {
    const abap = `
TYPES ty_quantity TYPE p LENGTH 8 DECIMALS 3.
DATA iv_reserve TYPE ty_quantity.
DATA val TYPE ty_quantity.
DATA(lv_allocatable) = val - iv_reserve.`;
    const identifier = resolveVariable(abap, "lv_allocatable");
    expect(identifier).to.not.equal(undefined);
    const type = identifier?.getType();
    expect(type).to.be.instanceof(Basic.PackedType);
    const packed = type as Basic.PackedType;
    expect(packed.getLength()).to.equal(8);
    expect(packed.getDecimals()).to.equal(0);
  });

  it("Inline object ref", () => {
    const abap = `
  CLASS lcl_foo DEFINITION.
  ENDCLASS.
  CLASS lcl_foo IMPLEMENTATION.
  ENDCLASS.
  DATA(lo_initial) = NEW lcl_foo( ).`;
    const identifier = resolveVariable(abap, "lo_initial");
    expect(identifier).to.not.equal(undefined);
    const type = identifier?.getType();
    expect(type).to.be.instanceof(Basic.ObjectReferenceType);
  });

  it("CAST dereference infers the referenced type", () => {
    const abap = `
FIELD-SYMBOLS <fs> TYPE REF TO data.
DATA(sdf) = CAST i( <fs> )->*.`;
    expectInteger(resolveVariable(abap, "sdf"));
  });

  it("CAST void types", () => {
    const abap = `DATA(li_source) = CAST if_oo_clif_source( cl_global=>bar( ) ).`;
    const identifier = resolveVariable(abap, "li_source");
    expect(identifier).to.not.equal(undefined);
    const type = identifier?.getType();
    expect(type).to.be.instanceof(Basic.VoidType);
  });

  it("CATCH into DATA", () => {
    const abap = `
TRY.
  CATCH cx_static_check INTO DATA(lx_error).
ENDTRY.`;
    const identifier = resolveVariable(abap, "lx_error");
    expect(identifier).to.not.equal(undefined);
    const type = identifier?.getType();
    expect(type).to.be.instanceof(Basic.VoidType);
  });

  it("CATCH multiple classes into DATA, unrelated classes give CX_ROOT", () => {
    const abap = `
CLASS cx_root DEFINITION.
ENDCLASS.
CLASS cx_root IMPLEMENTATION.
ENDCLASS.
CLASS cx_foo DEFINITION INHERITING FROM cx_root.
ENDCLASS.
CLASS cx_foo IMPLEMENTATION.
ENDCLASS.
CLASS cx_bar DEFINITION INHERITING FROM cx_root.
ENDCLASS.
CLASS cx_bar IMPLEMENTATION.
ENDCLASS.
TRY.
  CATCH cx_foo cx_bar INTO DATA(lx_error).
ENDTRY.`;
    const identifier = resolveVariable(abap, "lx_error");
    expect(identifier).to.not.equal(undefined);
    const type = identifier?.getType();
    expect(type).to.be.instanceof(Basic.ObjectReferenceType);
    expect((type as Basic.ObjectReferenceType).getIdentifierName().toLowerCase()).to.equal("cx_root");
  });

  it("CATCH multiple classes into DATA, siblings give CX_ROOT, not their common superclass", () => {
    const abap = `
CLASS cx_root DEFINITION.
ENDCLASS.
CLASS cx_root IMPLEMENTATION.
ENDCLASS.
CLASS cx_middle DEFINITION INHERITING FROM cx_root.
ENDCLASS.
CLASS cx_middle IMPLEMENTATION.
ENDCLASS.
CLASS cx_first DEFINITION INHERITING FROM cx_middle.
ENDCLASS.
CLASS cx_first IMPLEMENTATION.
ENDCLASS.
CLASS cx_second DEFINITION INHERITING FROM cx_middle.
ENDCLASS.
CLASS cx_second IMPLEMENTATION.
ENDCLASS.
TRY.
  CATCH cx_first cx_second INTO DATA(lx_error).
ENDTRY.`;
    const identifier = resolveVariable(abap, "lx_error");
    expect(identifier).to.not.equal(undefined);
    const type = identifier?.getType();
    expect(type).to.be.instanceof(Basic.ObjectReferenceType);
    expect((type as Basic.ObjectReferenceType).getIdentifierName().toLowerCase()).to.equal("cx_root");
  });

  it("CATCH into DATA, one class gives that class", () => {
    const abap = `
CLASS cx_root DEFINITION.
ENDCLASS.
CLASS cx_root IMPLEMENTATION.
ENDCLASS.
CLASS cx_middle DEFINITION INHERITING FROM cx_root.
ENDCLASS.
CLASS cx_middle IMPLEMENTATION.
ENDCLASS.
CLASS cx_first DEFINITION INHERITING FROM cx_middle.
ENDCLASS.
CLASS cx_first IMPLEMENTATION.
ENDCLASS.
CLASS cx_second DEFINITION INHERITING FROM cx_middle.
ENDCLASS.
CLASS cx_second IMPLEMENTATION.
ENDCLASS.
CLASS cx_child DEFINITION INHERITING FROM cx_first.
ENDCLASS.
CLASS cx_child IMPLEMENTATION.
ENDCLASS.
TRY.
  CATCH cx_first INTO DATA(lx_error).
ENDTRY.`;
    const type = resolveVariable(abap, "lx_error")?.getType();
    expect(type).to.be.instanceof(Basic.ObjectReferenceType);
    expect((type as Basic.ObjectReferenceType).getIdentifierName().toLowerCase()).to.equal("cx_first");
  });

  it("CATCH into DATA, a class followed by its superclass gives the superclass", () => {
    const abap = `
CLASS cx_root DEFINITION.
ENDCLASS.
CLASS cx_root IMPLEMENTATION.
ENDCLASS.
CLASS cx_middle DEFINITION INHERITING FROM cx_root.
ENDCLASS.
CLASS cx_middle IMPLEMENTATION.
ENDCLASS.
CLASS cx_first DEFINITION INHERITING FROM cx_middle.
ENDCLASS.
CLASS cx_first IMPLEMENTATION.
ENDCLASS.
CLASS cx_second DEFINITION INHERITING FROM cx_middle.
ENDCLASS.
CLASS cx_second IMPLEMENTATION.
ENDCLASS.
CLASS cx_child DEFINITION INHERITING FROM cx_first.
ENDCLASS.
CLASS cx_child IMPLEMENTATION.
ENDCLASS.
TRY.
  CATCH cx_first cx_middle INTO DATA(lx_error).
ENDTRY.`;
    const type = resolveVariable(abap, "lx_error")?.getType();
    expect(type).to.be.instanceof(Basic.ObjectReferenceType);
    expect((type as Basic.ObjectReferenceType).getIdentifierName().toLowerCase()).to.equal("cx_middle");
  });

  it("CATCH into DATA, a chain of superclasses gives the last one", () => {
    const abap = `
CLASS cx_root DEFINITION.
ENDCLASS.
CLASS cx_root IMPLEMENTATION.
ENDCLASS.
CLASS cx_middle DEFINITION INHERITING FROM cx_root.
ENDCLASS.
CLASS cx_middle IMPLEMENTATION.
ENDCLASS.
CLASS cx_first DEFINITION INHERITING FROM cx_middle.
ENDCLASS.
CLASS cx_first IMPLEMENTATION.
ENDCLASS.
CLASS cx_second DEFINITION INHERITING FROM cx_middle.
ENDCLASS.
CLASS cx_second IMPLEMENTATION.
ENDCLASS.
CLASS cx_child DEFINITION INHERITING FROM cx_first.
ENDCLASS.
CLASS cx_child IMPLEMENTATION.
ENDCLASS.
TRY.
  CATCH cx_child cx_first cx_middle INTO DATA(lx_error).
ENDTRY.`;
    const type = resolveVariable(abap, "lx_error")?.getType();
    expect(type).to.be.instanceof(Basic.ObjectReferenceType);
    expect((type as Basic.ObjectReferenceType).getIdentifierName().toLowerCase()).to.equal("cx_middle");
  });

  it("CATCH into DATA, siblings followed by their superclass give CX_ROOT", () => {
    const abap = `
CLASS cx_root DEFINITION.
ENDCLASS.
CLASS cx_root IMPLEMENTATION.
ENDCLASS.
CLASS cx_middle DEFINITION INHERITING FROM cx_root.
ENDCLASS.
CLASS cx_middle IMPLEMENTATION.
ENDCLASS.
CLASS cx_first DEFINITION INHERITING FROM cx_middle.
ENDCLASS.
CLASS cx_first IMPLEMENTATION.
ENDCLASS.
CLASS cx_second DEFINITION INHERITING FROM cx_middle.
ENDCLASS.
CLASS cx_second IMPLEMENTATION.
ENDCLASS.
CLASS cx_child DEFINITION INHERITING FROM cx_first.
ENDCLASS.
CLASS cx_child IMPLEMENTATION.
ENDCLASS.
TRY.
  CATCH cx_first cx_second cx_middle INTO DATA(lx_error).
ENDTRY.`;
    const type = resolveVariable(abap, "lx_error")?.getType();
    expect(type).to.be.instanceof(Basic.ObjectReferenceType);
    expect((type as Basic.ObjectReferenceType).getIdentifierName().toLowerCase()).to.equal("cx_root");
  });

  it("CATCH into DATA, a class, its superclass, then an unrelated class give CX_ROOT", () => {
    const abap = `
CLASS cx_root DEFINITION.
ENDCLASS.
CLASS cx_root IMPLEMENTATION.
ENDCLASS.
CLASS cx_middle DEFINITION INHERITING FROM cx_root.
ENDCLASS.
CLASS cx_middle IMPLEMENTATION.
ENDCLASS.
CLASS cx_first DEFINITION INHERITING FROM cx_middle.
ENDCLASS.
CLASS cx_first IMPLEMENTATION.
ENDCLASS.
CLASS cx_second DEFINITION INHERITING FROM cx_middle.
ENDCLASS.
CLASS cx_second IMPLEMENTATION.
ENDCLASS.
CLASS cx_child DEFINITION INHERITING FROM cx_first.
ENDCLASS.
CLASS cx_child IMPLEMENTATION.
ENDCLASS.
TRY.
  CATCH cx_child cx_first cx_second INTO DATA(lx_error).
ENDTRY.`;
    const type = resolveVariable(abap, "lx_error")?.getType();
    expect(type).to.be.instanceof(Basic.ObjectReferenceType);
    expect((type as Basic.ObjectReferenceType).getIdentifierName().toLowerCase()).to.equal("cx_root");
  });

  it("CATCH into DATA, siblings without a CX_ROOT definition give void", () => {
    const abap = `
CLASS lcx_base DEFINITION.
ENDCLASS.
CLASS lcx_base IMPLEMENTATION.
ENDCLASS.
CLASS lcx_a DEFINITION INHERITING FROM lcx_base.
ENDCLASS.
CLASS lcx_a IMPLEMENTATION.
ENDCLASS.
CLASS lcx_b DEFINITION INHERITING FROM lcx_base.
ENDCLASS.
CLASS lcx_b IMPLEMENTATION.
ENDCLASS.
TRY.
  CATCH lcx_a lcx_b INTO DATA(lx_error).
ENDTRY.`;
    const type = resolveVariable(abap, "lx_error")?.getType();
    expect(type).to.be.instanceof(Basic.VoidType);
  });

  it("CATCH multiple classes into DATA is voided when a class is unknown", () => {
    const abap = `
CLASS cx_known DEFINITION.
ENDCLASS.
CLASS cx_known IMPLEMENTATION.
ENDCLASS.
TRY.
  CATCH cx_known zcx_unknown INTO DATA(lx_error).
ENDTRY.`;
    const identifier = resolveVariable(abap, "lx_error");
    expect(identifier).to.not.equal(undefined);
    expect(identifier?.getType()).to.be.instanceof(Basic.VoidType);
  });

  it("Anything from voided type should give void", () => {
    const abap = `
  DATA lo_void TYPE REF TO cl_voided.
  DATA(lo_findings) = lo_void->findings.`;
    const identifier = resolveVariable(abap, "lo_findings");
    expect(identifier).to.not.equal(undefined);
    const type = identifier?.getType();
    expect(type).to.be.instanceof(Basic.VoidType);
  });

  it("Anything from voided type should give void, 2", () => {
    const abap = `DATA(foo) = cl_voided=>field.`;
    const identifier = resolveVariable(abap, "foo");
    expect(identifier).to.not.equal(undefined);
    const type = identifier?.getType();
    expect(type).to.be.instanceof(Basic.VoidType);
  });

  it("LOOP into inline", () => {
    const abap = `DATA tab TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
  LOOP AT tab INTO DATA(row).
  ENDLOOP.`;
    const identifier = resolveVariable(abap, "row");
    expect(identifier).to.not.equal(undefined);
    const type = identifier?.getType();
    expect(type).to.be.instanceof(Basic.StringType);
  });

  it("LOOP into inline fieldsymbol", () => {
    const abap = `
  DATA tab TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
  LOOP AT tab INTO FIELD-SYMBOL(<row>).
  ENDLOOP.`;
    const identifier = resolveVariable(abap, "<row>");
    expect(identifier).to.not.equal(undefined);
    const type = identifier?.getType();
    expect(type).to.be.instanceof(Basic.StringType);
  });

  it("Infer string type from string template", () => {
    const abap = `DATA(lv_name) = |sdfsdfsd|.`;
    const identifier = resolveVariable(abap, "lv_name");
    expect(identifier).to.not.equal(undefined);
    const type = identifier?.getType();
    expect(type).to.be.instanceof(Basic.StringType);
  });

  it("Infer integer type from integer", () => {
    const abap = `DATA(lv_name) = 123.`;
    const identifier = resolveVariable(abap, "lv_name");
    expect(identifier).to.not.equal(undefined);
    const type = identifier?.getType();
    expect(type).to.be.instanceof(Basic.IntegerType);
  });

  it("Infer type from interface constant", () => {
    const abap = `INTERFACE lif_def.
  CONSTANTS foo TYPE c VALUE '1'.
ENDINTERFACE.
DATA(bar) = lif_def=>foo.`;
    const identifier = resolveVariable(abap, "bar");
    expect(identifier).to.not.equal(undefined);
    const type = identifier?.getType();
    expect(type).to.be.instanceof(Basic.CharacterType);
  });

  it("Voided chain", () => {
    const abap = `DATA lo_void TYPE REF TO cl_anysomething.
    DATA(sdf) = lo_void->method( )->attribute->method( ).`;
    const identifier = resolveVariable(abap, "sdf");
    expect(identifier).to.not.equal(undefined);
    const type = identifier?.getType();
    expect(type).to.be.instanceof(Basic.VoidType);
  });

  it("Data reference", () => {
    const abap = `
INTERFACE lif_bar.
  TYPES: type TYPE string.
ENDINTERFACE.
DATA moo TYPE REF TO lif_bar=>type.`;
    const type = resolveVariable(abap, "moo");
    expect(type).to.not.equal(undefined);
    expect(type!.getType()).to.be.instanceof(Basic.DataReference);
  });

  it("TYPE ANY TABLE", () => {
    const abap = `FIELD-SYMBOLS <lt_any> TYPE ANY TABLE.`;
    const type = resolveVariable(abap, "<lt_any>");
    expect(type).to.not.equal(undefined);
    expect(type!.getType()).to.be.instanceof(Basic.TableType);
  });

  it("TYPE INDEX TABLE", () => {
    const abap = `FIELD-SYMBOLS <lt_index> TYPE INDEX TABLE.`;
    const type = resolveVariable(abap, "<lt_index>");
    expect(type).to.not.equal(undefined);
    expect(type!.getType()).to.be.instanceof(Basic.TableType);
  });

  it("READ TABLE INTO inline data", () => {
    const abap = `
      DATA lt_bar TYPE STANDARD TABLE OF string WITH EMPTY KEY.
      READ TABLE lt_bar INTO DATA(lv_bar) INDEX 1.`;
    const type = resolveVariable(abap, "lv_bar");
    expect(type).to.not.equal(undefined);
    expect(type!.getType()).to.be.instanceof(Basic.StringType);
  });

  it("SELECT from voided table to inline definition", () => {
    const abap = `SELECT * FROM sdfsd INTO TABLE @DATA(lt_tab).`;
    const type = resolveVariable(abap, "lt_tab");
    expect(type).to.not.equal(undefined);
    const tt = type!.getType();
    expect(tt).to.be.instanceof(Basic.TableType);
    expect((tt as Basic.TableType).getRowType()).to.be.instanceof(Basic.VoidType);
  });

  it("SELECT join fields into inline table", () => {
    const left = buildDatabaseTable("ZJOIN_LEFT", [{name: "ID", length: 2}]);
    const right = buildDatabaseTable("ZJOIN_RIGHT", [{name: "ID", length: 4}]);
    const abap = `SELECT l~id AS left_id, r~id AS right_id
      FROM zjoin_left AS l
      INNER JOIN zjoin_right AS r ON l~id = r~id
      INTO TABLE @DATA(result).`;
    const result = runMulti([
      {filename: "zjoin_left.tabl.xml", contents: left},
      {filename: "zjoin_right.tabl.xml", contents: right},
      {filename: "zfoobar.prog.abap", contents: abap}], "result");

    const rowType = expectTable(result);
    expect(rowType).to.be.instanceof(Basic.StructureType);
    const structure = rowType as Basic.StructureType;
    expect(structure.getComponentByName("left_id")).to.be.instanceof(Basic.CharacterType);
    expect((structure.getComponentByName("left_id") as Basic.CharacterType).getLength()).to.equal(2);
    expect(structure.getComponentByName("right_id")).to.be.instanceof(Basic.CharacterType);
    expect((structure.getComponentByName("right_id") as Basic.CharacterType).getLength()).to.equal(4);
  });

  it("SELECT join star into inline table", () => {
    const left = buildDatabaseTable("ZJOIN_LEFT", [{name: "ID", length: 2}]);
    const right = buildDatabaseTable("ZJOIN_RIGHT", [{name: "ID", length: 4}]);
    const abap = `SELECT *
      FROM zjoin_left AS l
      INNER JOIN zjoin_right AS r ON l~id = r~id
      INTO TABLE @DATA(result).`;
    const result = runMulti([
      {filename: "zjoin_left.tabl.xml", contents: left},
      {filename: "zjoin_right.tabl.xml", contents: right},
      {filename: "zfoobar.prog.abap", contents: abap}], "result");

    const rowType = expectTable(result);
    expect(rowType).to.be.instanceof(Basic.StructureType);
    const structure = rowType as Basic.StructureType;
    expect(structure.getComponentByName("l")).to.be.instanceof(Basic.StructureType);
    expect(structure.getComponentByName("r")).to.be.instanceof(Basic.StructureType);
    const leftId = (structure.getComponentByName("l") as Basic.StructureType).getComponentByName("id");
    const rightId = (structure.getComponentByName("r") as Basic.StructureType).getComponentByName("id");
    expect((leftId as Basic.CharacterType).getLength()).to.equal(2);
    expect((rightId as Basic.CharacterType).getLength()).to.equal(4);
  });

  const zselCond = () => buildDatabaseTable("ZSEL_COND", [
    {name: "MANDT", length: 3},
    {name: "KEYVAL", length: 30},
    {name: "STATUS", length: 1}]);

  function runSelCond(abap: string, name: string) {
    return runMulti([
      {filename: "zsel_cond.tabl.xml", contents: zselCond()},
      {filename: "zfoobar.prog.abap", contents: abap}], name);
  }

  function expectCharComponent(structure: Basic.StructureType, name: string, length: number) {
    const component = structure.getComponentByName(name);
    expect(component, name).to.be.instanceof(Basic.CharacterType);
    expect((component as Basic.CharacterType).getLength(), name).to.equal(length);
  }

  it("DATA TYPE DDIC structure, keeps the DDIC name", () => {
    const identifier = runSelCond(`DATA s TYPE zsel_cond.`, "s");
    expectStructure(identifier);
    expect(identifier!.getType().getQualifiedName()).to.equal("ZSEL_COND");
    expect(identifier!.getType().getDDICName()).to.equal("ZSEL_COND");
  });

  it("TYPES TYPE DDIC structure, new local type, #4608", () => {
    const identifier = runSelCond(`
TYPES ty_alias TYPE zsel_cond.
DATA s TYPE ty_alias.`, "s");
    expectStructure(identifier);
    const type = identifier!.getType() as Basic.StructureType;
    expect(type.getQualifiedName()).to.equal("ty_alias");
    expect(type.getDDICName()).to.equal(undefined);
    expectCharComponent(type, "KEYVAL", 30);
  });

  it("TYPES TYPE local structure, new qualified name", () => {
    const abap = `
TYPES: BEGIN OF ty_base,
         field TYPE i,
       END OF ty_base.
TYPES ty_alias TYPE ty_base.
DATA s TYPE ty_alias.`;
    const identifier = resolveVariable(abap, "s");
    expectStructure(identifier);
    expect(identifier!.getType().getQualifiedName()).to.equal("ty_alias");
  });

  it("TYPES TYPE local integer, string and table, new qualified name, #4609", () => {
    const abap = `
TYPES loc_i_base TYPE i.
TYPES loc_str_base TYPE string.
TYPES loc_tab_base TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
TYPES ty_loc_i TYPE loc_i_base.
TYPES ty_loc_str TYPE loc_str_base.
TYPES ty_loc_tab TYPE loc_tab_base.
DATA d_loc_i TYPE ty_loc_i.
DATA d_loc_str TYPE ty_loc_str.
DATA d_loc_tab TYPE ty_loc_tab.`;
    const expected: [string, string, any][] = [
      ["d_loc_i", "ty_loc_i", Basic.IntegerType],
      ["d_loc_str", "ty_loc_str", Basic.StringType],
      ["d_loc_tab", "ty_loc_tab", Basic.TableType]];
    for (const [name, qualifiedName, clas] of expected) {
      const identifier = resolveVariable(abap, name);
      expect(identifier!.getType(), name).to.be.instanceof(clas);
      expect(identifier!.getType().getQualifiedName(), name).to.equal(qualifiedName);
    }
  });

  it("TYPES TYPE DDIC data elements and table type, new local type, #4609", () => {
    const doma = (name: string, dataType: string) => `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_DOMA" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD01V>
    <DOMNAME>${name}</DOMNAME>
    <DDLANGUAGE>E</DDLANGUAGE>
    <DATATYPE>${dataType}</DATATYPE>
    <LENG>000010</LENG>
    <OUTPUTLEN>000010</OUTPUTLEN>
    <DDTEXT>domain</DDTEXT>
   </DD01V>
  </asx:values>
 </asx:abap>
</abapGit>`;
    const dtel = (name: string) => `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_DTEL" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD04V>
    <ROLLNAME>${name}</ROLLNAME>
    <DDLANGUAGE>E</DDLANGUAGE>
    <DOMNAME>${name}</DOMNAME>
    <DDTEXT>data element</DDTEXT>
    <REFKIND>D</REFKIND>
   </DD04V>
  </asx:values>
 </asx:abap>
</abapGit>`;
    const ttyp = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_TTYP" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD40V>
    <TYPENAME>ZSTRING_TABLE</TYPENAME>
    <DDLANGUAGE>E</DDLANGUAGE>
    <DATATYPE>STRG</DATATYPE>
    <ACCESSMODE>T</ACCESSMODE>
    <KEYDEF>D</KEYDEF>
    <KEYKIND>N</KEYKIND>
   </DD40V>
  </asx:values>
 </asx:abap>
</abapGit>`;
    const files = [
      {filename: "zchar10.doma.xml", contents: doma("ZCHAR10", "CHAR")},
      {filename: "zchar10.dtel.xml", contents: dtel("ZCHAR10")},
      {filename: "zint4.doma.xml", contents: doma("ZINT4", "INT4")},
      {filename: "zint4.dtel.xml", contents: dtel("ZINT4")},
      {filename: "zstring_table.ttyp.xml", contents: ttyp}];
    const abap = `
TYPES ty_char10 TYPE zchar10.
TYPES ty_int4 TYPE zint4.
TYPES ty_string_table TYPE zstring_table.
DATA d_char10 TYPE ty_char10.
DATA d_int4 TYPE ty_int4.
DATA d_string_table TYPE ty_string_table.`;
    const expected: [string, string, any][] = [
      ["d_char10", "ty_char10", Basic.CharacterType],
      ["d_int4", "ty_int4", Basic.IntegerType],
      ["d_string_table", "ty_string_table", Basic.TableType]];
    for (const [name, qualifiedName, clas] of expected) {
      const identifier = runMulti([...files, {filename: "zfoobar.prog.abap", contents: abap}], name);
      expect(identifier!.getType(), name).to.be.instanceof(clas);
      expect(identifier!.getType().getQualifiedName(), name).to.equal(qualifiedName);
      expect(identifier!.getType().getDDICName(), name).to.equal(undefined);
    }
  });

  it("DATA TYPE DDIC character data element, keeps the DDIC name", () => {
    const identifier = runMulti([
      {filename: "zchar1.dtel.xml", contents: `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_DTEL" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD04V>
    <ROLLNAME>ZCHAR1</ROLLNAME>
    <DDLANGUAGE>E</DDLANGUAGE>
    <DDTEXT>data element</DDTEXT>
    <DATATYPE>CHAR</DATATYPE>
    <LENG>000001</LENG>
   </DD04V>
  </asx:values>
 </asx:abap>
</abapGit>`},
      {filename: "zfoobar.prog.abap", contents: `DATA d TYPE zchar1.`}], "d");
    expect(identifier!.getType()).to.be.instanceof(Basic.CharacterType);
    expect(identifier!.getType().getQualifiedName()).to.equal("ZCHAR1");
    expect(identifier!.getType().getDDICName()).to.equal("ZCHAR1");
  });

  it("DDIC INT1, INT2 and INT4 keep their byte size, also after TYPES", () => {
    const dtel = (name: string, dataType: string, length: string) => `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_DTEL" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD04V>
    <ROLLNAME>${name}</ROLLNAME>
    <DDLANGUAGE>E</DDLANGUAGE>
    <DDTEXT>data element</DDTEXT>
    <DATATYPE>${dataType}</DATATYPE>
    <LENG>${length}</LENG>
   </DD04V>
  </asx:values>
 </asx:abap>
</abapGit>`;
    const tabl = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_TABL" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD02V>
    <TABNAME>ZINTS</TABNAME>
    <DDLANGUAGE>E</DDLANGUAGE>
    <TABCLASS>INTTAB</TABCLASS>
    <DDTEXT>integers</DDTEXT>
    <EXCLASS>1</EXCLASS>
   </DD02V>
   <DD03P_TABLE>
    <DD03P>
     <FIELDNAME>ONE</FIELDNAME>
     <ADMINFIELD>0</ADMINFIELD>
     <INTTYPE>b</INTTYPE>
     <INTLEN>000001</INTLEN>
     <DATATYPE>INT1</DATATYPE>
     <LENG>000003</LENG>
     <MASK>  INT1</MASK>
    </DD03P>
    <DD03P>
     <FIELDNAME>TWO</FIELDNAME>
     <ADMINFIELD>0</ADMINFIELD>
     <INTTYPE>s</INTTYPE>
     <INTLEN>000002</INTLEN>
     <DATATYPE>INT2</DATATYPE>
     <LENG>000005</LENG>
     <MASK>  INT2</MASK>
    </DD03P>
   </DD03P_TABLE>
  </asx:values>
 </asx:abap>
</abapGit>`;
    const files = [
      {filename: "zint1.dtel.xml", contents: dtel("ZINT1", "INT1", "000003")},
      {filename: "zint2.dtel.xml", contents: dtel("ZINT2", "INT2", "000005")},
      {filename: "zint4.dtel.xml", contents: dtel("ZINT4", "INT4", "000010")},
      {filename: "zints.tabl.xml", contents: tabl},
      {filename: "zfoobar.prog.abap", contents: `
TYPES ty_int1 TYPE zint1.
DATA d_int1 TYPE zint1.
DATA l_int1 TYPE ty_int1.
DATA d_int2 TYPE zint2.
DATA d_int4 TYPE zint4.
DATA d_i TYPE i.
DATA d_one TYPE zints-one.
DATA d_two TYPE zints-two.`}];
    const expected: [string, number, string, string][] = [
      ["d_int1", 1, "```b```", "abap.int1"],
      ["l_int1", 1, "```b```", "abap.int1"],
      ["d_int2", 2, "```s```", "abap.int2"],
      ["d_int4", 4, "```i```", "abap.int4"],
      ["d_i", 4, "```i```", "abap.int4"],
      ["d_one", 1, "```b```", "abap.int1"],
      ["d_two", 2, "```s```", "abap.int2"]];
    for (const [name, bytes, text, cds] of expected) {
      const type = runMulti(files.slice(), name)!.getType();
      expect(type, name).to.be.instanceof(Basic.IntegerType);
      expect((type as Basic.IntegerType).getBytes(), name).to.equal(bytes);
      expect(type.toText(0), name).to.equal(text);
      expect(type.toABAP(), name).to.equal("i");
      expect(type.toCDS(), name).to.equal(cds);
    }
  });

  it("DATA TYPE DDIC data elements of any data type and table type, keeps the DDIC name, #4610", () => {
    const doma = (name: string, dataType: string, length: string) => `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_DOMA" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD01V>
    <DOMNAME>${name}</DOMNAME>
    <DDLANGUAGE>E</DDLANGUAGE>
    <DATATYPE>${dataType}</DATATYPE>
    <LENG>${length}</LENG>
    <DDTEXT>domain</DDTEXT>
   </DD01V>
  </asx:values>
 </asx:abap>
</abapGit>`;
    const dtel = (name: string) => `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_DTEL" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD04V>
    <ROLLNAME>${name}</ROLLNAME>
    <DDLANGUAGE>E</DDLANGUAGE>
    <DOMNAME>${name}</DOMNAME>
    <DDTEXT>data element</DDTEXT>
    <REFKIND>D</REFKIND>
   </DD04V>
  </asx:values>
 </asx:abap>
</abapGit>`;
    const ttyp = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_TTYP" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD40V>
    <TYPENAME>ZSTRING_TABLE</TYPENAME>
    <DDLANGUAGE>E</DDLANGUAGE>
    <DATATYPE>STRG</DATATYPE>
    <ACCESSMODE>T</ACCESSMODE>
    <KEYDEF>D</KEYDEF>
    <KEYKIND>N</KEYKIND>
   </DD40V>
  </asx:values>
 </asx:abap>
</abapGit>`;
    const elements: [string, string, string, any][] = [
      ["ZINT4", "INT4", "000010", Basic.IntegerType],
      ["ZINT8", "INT8", "000019", Basic.Integer8Type],
      ["ZSTRING", "STRG", "000000", Basic.StringType],
      ["ZXSTRING", "RSTR", "000000", Basic.XStringType],
      ["ZNUMC4", "NUMC", "000004", Basic.NumericType],
      ["ZRAW16", "RAW", "000016", Basic.HexType],
      ["ZDATS", "DATS", "000008", Basic.DateType],
      ["ZTIMS", "TIMS", "000006", Basic.TimeType],
      ["ZFLTP", "FLTP", "000016", Basic.FloatType],
      ["ZDF16_RAW", "DF16_RAW", "000016", Basic.DecFloat16Type],
      ["ZDF34_DEC", "DF34_DEC", "000031", Basic.DecFloat34Type]];
    const files = [{filename: "zstring_table.ttyp.xml", contents: ttyp}];
    for (const [name, dataType, length] of elements) {
      files.push({filename: name.toLowerCase() + ".doma.xml", contents: doma(name, dataType, length)});
      files.push({filename: name.toLowerCase() + ".dtel.xml", contents: dtel(name)});
    }
    const expected: [string, any][] = [...elements.map(e => [e[0], e[3]] as [string, any]),
      ["ZSTRING_TABLE", Basic.TableType]];
    const abap = expected.map(e => `DATA d_${e[0]} TYPE ${e[0]}.\nTYPES ty_${e[0]} TYPE ${e[0]}.\nDATA l_${e[0]} TYPE ty_${e[0]}.`).join("\n");
    for (const [name, clas] of expected) {
      const all = [...files, {filename: "zfoobar.prog.abap", contents: abap}];
      const direct = runMulti(all.slice(), "d_" + name);
      expect(direct!.getType(), name).to.be.instanceof(clas);
      expect(direct!.getType().getQualifiedName(), name).to.equal(name);
      expect(direct!.getType().getDDICName(), name).to.equal(name);
      // TYPES creates a new type, it is no longer the DDIC type
      const local = runMulti(all.slice(), "l_" + name);
      expect(local!.getType(), name).to.be.instanceof(clas);
      expect(local!.getType().getQualifiedName(), name).to.equal("ty_" + name);
      expect(local!.getType().getDDICName(), name).to.equal(undefined);
    }
  });

  it("TYPES TYPE DDIC packed data element, new local type", () => {
    const files = [
      {filename: "zdec.doma.xml", contents: `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_DOMA" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD01V>
    <DOMNAME>ZDEC</DOMNAME>
    <DDLANGUAGE>E</DDLANGUAGE>
    <DATATYPE>DEC</DATATYPE>
    <LENG>000015</LENG>
    <DECIMALS>000002</DECIMALS>
    <DDTEXT>domain</DDTEXT>
   </DD01V>
  </asx:values>
 </asx:abap>
</abapGit>`},
      {filename: "zdec.dtel.xml", contents: `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_DTEL" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD04V>
    <ROLLNAME>ZDEC</ROLLNAME>
    <DDLANGUAGE>E</DDLANGUAGE>
    <DOMNAME>ZDEC</DOMNAME>
    <DDTEXT>data element</DDTEXT>
    <REFKIND>D</REFKIND>
   </DD04V>
  </asx:values>
 </asx:abap>
</abapGit>`}];
    const abap = `
DATA d_dec TYPE zdec.
TYPES ty_dec TYPE zdec.
DATA l_dec TYPE ty_dec.`;
    const all = [...files, {filename: "zfoobar.prog.abap", contents: abap}];

    const direct = runMulti(all.slice(), "d_dec");
    expect(direct!.getType()).to.be.instanceof(Basic.PackedType);
    expect(direct!.getType().getQualifiedName()).to.equal("ZDEC");
    expect(direct!.getType().getDDICName()).to.equal("ZDEC");

    // TYPES creates a new type, it is no longer the DDIC type
    const local = runMulti(all.slice(), "l_dec");
    const type = local!.getType() as Basic.PackedType;
    expect(type).to.be.instanceof(Basic.PackedType);
    expect(type.getQualifiedName()).to.equal("ty_dec");
    expect(type.getDDICName()).to.equal(undefined);
    expect(type.getLength()).to.equal(8);
    expect(type.getDecimals()).to.equal(2);
    expect(type.getDescription()).to.equal("data element");
  });

  it("TYPES TYPE local packed, decfloat16, decfloat34 and utclong, new qualified name", () => {
    const abap = `
TYPES loc_p_base TYPE p LENGTH 8 DECIMALS 2.
TYPES loc_df16_base TYPE decfloat16.
TYPES loc_df34_base TYPE decfloat34.
TYPES loc_utcl_base TYPE utclong.
TYPES ty_loc_p TYPE loc_p_base.
TYPES ty_loc_df16 TYPE loc_df16_base.
TYPES ty_loc_df34 TYPE loc_df34_base.
TYPES ty_loc_utcl TYPE loc_utcl_base.
DATA d_loc_p TYPE ty_loc_p.
DATA d_loc_df16 TYPE ty_loc_df16.
DATA d_loc_df34 TYPE ty_loc_df34.
DATA d_loc_utcl TYPE ty_loc_utcl.`;
    const expected: [string, string, any][] = [
      ["d_loc_p", "ty_loc_p", Basic.PackedType],
      ["d_loc_df16", "ty_loc_df16", Basic.DecFloat16Type],
      ["d_loc_df34", "ty_loc_df34", Basic.DecFloat34Type],
      ["d_loc_utcl", "ty_loc_utcl", Basic.UTCLongType]];
    for (const [name, qualifiedName, clas] of expected) {
      const identifier = resolveVariable(abap, name);
      expect(identifier!.getType(), name).to.be.instanceof(clas);
      expect(identifier!.getType().getQualifiedName(), name).to.equal(qualifiedName);
    }
    const packed = resolveVariable(abap, "d_loc_p")!.getType() as Basic.PackedType;
    expect(packed.getLength()).to.equal(8);
    expect(packed.getDecimals()).to.equal(2);
  });

  it("SELECT substring columns into inline table", () => {
    const abap = `
DATA lr_cust TYPE RANGE OF string.
SELECT DISTINCT substring( keyval, 1, 10 ) AS cust,
                substring( keyval, 11, 7 ) AS prod
  FROM zsel_cond
  WHERE status = @space
    AND substring( keyval, 1, 10 ) IN @lr_cust
  INTO TABLE @DATA(lt_result).`;
    const rowType = expectTable(runSelCond(abap, "lt_result"));
    expect(rowType).to.be.instanceof(Basic.StructureType);
    const structure = rowType as Basic.StructureType;
    expect(structure.getComponents().map(c => c.name)).to.deep.equal(["cust", "prod"]);
    expectCharComponent(structure, "cust", 10);
    expectCharComponent(structure, "prod", 7);
  });

  it("SELECT plain field and substring column into inline table", () => {
    const abap = `
SELECT status, substring( keyval, 1, 10 ) AS cust
  FROM zsel_cond
  INTO TABLE @DATA(lt_result).`;
    const structure = expectTable(runSelCond(abap, "lt_result")) as Basic.StructureType;
    expect(structure).to.be.instanceof(Basic.StructureType);
    expect(structure.getComponents().map(c => c.name)).to.deep.equal(["STATUS", "cust"]);
    expectCharComponent(structure, "STATUS", 1);
    expectCharComponent(structure, "cust", 10);
  });

  it("SELECT substring with host variable length, column voided", () => {
    const abap = `
DATA lv_len TYPE i.
SELECT status, substring( keyval, 1, @lv_len ) AS cust
  FROM zsel_cond
  INTO TABLE @DATA(lt_result).`;
    const structure = expectTable(runSelCond(abap, "lt_result")) as Basic.StructureType;
    expect(structure).to.be.instanceof(Basic.StructureType);
    expectCharComponent(structure, "STATUS", 1);
    expect(structure.getComponentByName("cust")).to.be.instanceof(Basic.VoidType);
  });

  it("SELECT upper and nested functions into inline table", () => {
    const abap = `
SELECT upper( keyval ) AS up, lower( substring( keyval, 1, 4 ) ) AS low
  FROM zsel_cond
  INTO TABLE @DATA(lt_result).`;
    const structure = expectTable(runSelCond(abap, "lt_result")) as Basic.StructureType;
    expect(structure).to.be.instanceof(Basic.StructureType);
    expectCharComponent(structure, "up", 30);
    expectCharComponent(structure, "low", 4);
  });

  it("SELECT function column without alias, voided", () => {
    const abap = `
SELECT status, substring( keyval, 1, 10 )
  FROM zsel_cond
  INTO TABLE @DATA(lt_result).`;
    expectVoid(runSelCond(abap, "lt_result"));
  });

  it("SELECT SINGLE substring columns into inline structure", () => {
    const abap = `
SELECT SINGLE status, substring( keyval, 11, 7 ) AS prod
  FROM zsel_cond
  INTO @DATA(ls_result).`;
    const components = expectStructure(runSelCond(abap, "ls_result"));
    expect(components.map(c => c.name)).to.deep.equal(["STATUS", "prod"]);
    expect((components[1].type as Basic.CharacterType).getLength()).to.equal(7);
  });

  it("SELECT SINGLE single substring column into inline field", () => {
    const abap = `
SELECT SINGLE substring( keyval, 1, 10 ) AS cust
  FROM zsel_cond
  INTO @DATA(lv_cust).`;
    expectCharacter(runSelCond(abap, "lv_cust"), 10);
  });

  it("SELECT SINGLE host constant into inline field", () => {
    const abap = `SELECT SINGLE @abap_true FROM zsel_cond INTO @DATA(lv_exists).`;
    const identifier = runSelCond(abap, "lv_exists");
    expectCharacter(identifier, 1);
    expect(identifier!.getType().getQualifiedName()?.toUpperCase()).to.equal("ABAP_BOOL");
  });

  it("SELECT SINGLE host variable into inline field", () => {
    const abap = `
DATA lv_int TYPE i.
SELECT SINGLE @lv_int FROM zsel_cond INTO @DATA(lv_result).`;
    const identifier = runSelCond(abap, "lv_result");
    expect(identifier).to.not.equal(undefined);
    expect(identifier!.getType()).to.be.instanceof(Basic.IntegerType);
  });

  it("SELECT SINGLE host variable with alias into inline field", () => {
    const abap = `
DATA lv_char TYPE c LENGTH 5.
SELECT SINGLE @lv_char AS foo FROM zsel_cond INTO @DATA(lv_result).`;
    expectCharacter(runSelCond(abap, "lv_result"), 5);
  });

  it("SELECT SINGLE parenthesized host component into inline field", () => {
    const abap = `
TYPES: BEGIN OF ty_struc,
         field TYPE c LENGTH 7,
       END OF ty_struc.
DATA ls_struc TYPE ty_struc.
SELECT SINGLE @( ls_struc-field ) FROM zsel_cond INTO @DATA(lv_result).`;
    expectCharacter(runSelCond(abap, "lv_result"), 7);
  });

  it("SELECT SINGLE host variable from voided table into inline field", () => {
    const abap = `
DATA lv_int TYPE i.
SELECT SINGLE @lv_int FROM t100 INTO @DATA(lv_result).`;
    const identifier = resolveVariable(abap, "lv_result");
    expect(identifier).to.not.equal(undefined);
    expect(identifier!.getType()).to.be.instanceof(Basic.IntegerType);
  });

  it("SELECT SINGLE unknown host variable into inline field, voided", () => {
    const abap = `SELECT SINGLE @lv_unknown FROM zsel_cond INTO @DATA(lv_result).`;
    const identifier = runSelCond(abap, "lv_result");
    expectVoid(identifier);
    expect((identifier!.getType() as Basic.VoidType).getVoided()).to.not.equal(CheckSyntaxKey);
  });

  it("SELECT SINGLE host variable arithmetic into inline field", () => {
    const abap = `
DATA lv_int TYPE i.
SELECT SINGLE @lv_int + 1 FROM zsel_cond INTO @DATA(lv_result).`;
    expect(runSelCond(abap, "lv_result")!.getType()).to.be.instanceof(Basic.IntegerType);
  });

  it("SELECT SINGLE column into inline field", () => {
    const abap = `SELECT SINGLE keyval FROM zsel_cond INTO @DATA(lv_result).`;
    expectCharacter(runSelCond(abap, "lv_result"), 30);
  });

  it("SELECT single substring column into inline table", () => {
    const abap = `
SELECT substring( keyval, 1, 10 ) AS cust
  FROM zsel_cond
  INTO TABLE @DATA(lt_result).`;
    const structure = expectTable(runSelCond(abap, "lt_result")) as Basic.StructureType;
    expect(structure).to.be.instanceof(Basic.StructureType);
    expect(structure.getComponents().map(c => c.name)).to.deep.equal(["cust"]);
    expectCharComponent(structure, "cust", 10);
  });

  it("SELECT SINGLE substring into inline list", () => {
    const abap = `
SELECT SINGLE status, substring( keyval, 1, 10 )
  FROM zsel_cond
  INTO (@DATA(lv_status), @DATA(lv_cust)).`;
    expectCharacter(runSelCond(abap, "lv_status"), 1);
    expectCharacter(runSelCond(abap, "lv_cust"), 10);
  });

  it("SELECT join with substring column into inline table", () => {
    const right = buildDatabaseTable("ZJOIN_RIGHT", [{name: "ID", length: 4}]);
    const abap = `SELECT r~id, substring( c~keyval, 1, 10 ) AS cust
      FROM zsel_cond AS c
      INNER JOIN zjoin_right AS r ON c~status = r~id
      INTO TABLE @DATA(result).`;
    const result = runMulti([
      {filename: "zsel_cond.tabl.xml", contents: zselCond()},
      {filename: "zjoin_right.tabl.xml", contents: right},
      {filename: "zfoobar.prog.abap", contents: abap}], "result");
    const structure = expectTable(result) as Basic.StructureType;
    expect(structure).to.be.instanceof(Basic.StructureType);
    expectCharComponent(structure, "ID", 4);
    expectCharComponent(structure, "cust", 10);
  });

  it("SELECT SINGLE, voided", () => {
    const abap = `SELECT SINGLE * FROM something INTO @DATA(ls_data).`;
    const type = resolveVariable(abap, "ls_data");
    expect(type).to.not.equal(undefined);
    expect(type!.getType()).to.be.instanceof(Basic.VoidType);
  });

  it("call chain inline integer", () => {
    const abap = `
CLASS lcl_bar DEFINITION.
  PUBLIC SECTION.
    TYPES: BEGIN OF ty_bar,
             field TYPE i,
           END OF ty_bar.
    CLASS-METHODS: method RETURNING VALUE(val) TYPE ty_bar.
ENDCLASS.
CLASS lcl_bar IMPLEMENTATION.
  METHOD method.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  DATA(bar) = lcl_bar=>method( )-field.`;
    const type = resolveVariable(abap, "bar");
    expect(type).to.not.equal(undefined);
    expect(type!.getType()).to.be.instanceof(Basic.IntegerType);
  });

  it("field chain with table expression", () => {
    const abap = `
TYPES: BEGIN OF ty_bar,
         name  TYPE string,
         value TYPE i,
       END OF ty_bar.
DATA lt_params TYPE STANDARD TABLE OF ty_bar WITH EMPTY KEY.
DATA(lv_len) = lt_params[ name = 'filesize' ]-value.`;
    const type = resolveVariable(abap, "lv_len");
    expect(type).to.not.equal(undefined);
    expect(type!.getType()).to.be.instanceof(Basic.IntegerType);
  });

  it("Source type VALUE", () => {
    const abap = `
TYPES: BEGIN OF ty_foo,
  bar TYPE i,
END OF ty_foo.
DATA(bar) = VALUE ty_foo( bar = 2 ).`;
    const type = resolveVariable(abap, "bar");
    expect(type).to.not.equal(undefined);
    expect(type!.getType()).to.be.instanceof(Basic.StructureType);
  });

  it("SELECTION-SCREEN COMMENT", () => {
    const abap = `
SELECTION-SCREEN COMMENT /1(55) s_cmnt.
s_cmnt = 'Comment'.`;
    const identifier = resolveVariable(abap, "s_cmnt");
    expect(identifier).to.not.equal(undefined);
    expect(identifier?.getType()).to.be.instanceof(Basic.CharacterType);
  });

  it("SELECTION-SCREEN PUSHBUTTON", () => {
    const abap = `
SELECTION-SCREEN PUSHBUTTON /1(55) s_butt USER-COMMAND butt.
s_butt = 'Button'.`;
    const identifier = resolveVariable(abap, "s_butt");
    expect(identifier).to.not.equal(undefined);
    expect(identifier?.getType()).to.be.instanceof(Basic.CharacterType);
  });

  it("INSERT INTO TABLE ASSIGNING inline", () => {
    const abap = `
DATA: lt_list TYPE STANDARD TABLE OF string,
      lv_list LIKE LINE OF lt_list.
INSERT lv_list INTO TABLE lt_list ASSIGNING FIELD-SYMBOL(<lv_list>).`;
    const identifier = resolveVariable(abap, "<lv_list>");
    expect(identifier).to.not.equal(undefined);
    expect(identifier?.getType()).to.be.instanceof(Basic.StringType);
  });

  it("READ TABLE ASSIGNING inline", () => {
    const abap = `
TYPES: BEGIN OF ty_path,
         path TYPE string,
       END OF ty_path.
DATA: lt_paths TYPE STANDARD TABLE OF ty_path.
READ TABLE lt_paths ASSIGNING FIELD-SYMBOL(<ls_path>) WITH KEY path = 'foobar'.`;
    const identifier = resolveVariable(abap, "<ls_path>");
    expect(identifier).to.not.equal(undefined);
    expect(identifier?.getType()).to.be.instanceof(Basic.StructureType);
  });

  it("inline CONV xstring", () => {
    const abap = `DATA(lv_hex) = CONV xstring( '11' ).`;
    const identifier = resolveVariable(abap, "lv_hex");
    expect(identifier).to.not.equal(undefined);
    expect(identifier?.getType()).to.be.instanceof(Basic.XStringType);
  });

  it("inline CONVERT TEXT, xstring", () => {
    const abap = `CONVERT TEXT 'a' INTO SORTABLE CODE DATA(lv_hex).`;
    const identifier = resolveVariable(abap, "lv_hex");
    expect(identifier).to.not.equal(undefined);
    expect(identifier?.getType()).to.be.instanceof(Basic.XStringType);
  });

  it("SPLIT INTO TABLE inline", () => {
    const abap = `DATA lv_field TYPE string.
    SPLIT lv_field AT 'abc' INTO TABLE DATA(lt_field).`;
    const identifier = resolveVariable(abap, "lt_field");
    expect(identifier).to.not.equal(undefined);
    expect(identifier?.getType()).to.be.instanceof(Basic.TableType);
  });

  it("SPLIT INTO TABLE inline, a standard table with the default key", () => {
    const abap = `DATA lv_field TYPE string.
    SPLIT lv_field AT ',' INTO TABLE DATA(lt_field).`;
    const tt = resolveVariable(abap, "lt_field")?.getType() as Basic.TableType;
    expect(tt.getRowType()).to.be.instanceof(Basic.StringType);
    expect(tt.getAccessType()).to.equal(Basic.TableAccessType.standard);
    expect(tt.getOptions().keyType).to.equal(Basic.TableKeyType.default);
    expect(tt.getOptions().primaryKey?.isUnique).to.equal(false);
    expect(tt.getOptions().secondary ?? []).to.have.length(0);
  });

  it("SPLIT INTO TABLE inline, byte mode, a standard table of xstring", () => {
    const abap = `DATA lv_hex TYPE xstring.
    SPLIT lv_hex AT lv_hex INTO TABLE FINAL(lt_hex) IN BYTE MODE.`;
    const tt = resolveVariable(abap, "lt_hex")?.getType() as Basic.TableType;
    expect(tt.getRowType()).to.be.instanceof(Basic.XStringType);
    expect(tt.getAccessType()).to.equal(Basic.TableAccessType.standard);
    expect(tt.getOptions().keyType).to.equal(Basic.TableKeyType.default);
  });

  it("REPLACE ALL OCCURRENCES RESULTS inline, a standard table with the default key", () => {
    const abap = `DATA t TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
    REPLACE ALL OCCURRENCES OF 'ab' IN TABLE t WITH 'x' RESULTS DATA(d).`;
    const tt = resolveVariable(abap, "d")?.getType() as Basic.TableType;
    expect(tt).to.be.instanceof(Basic.TableType);
    expect(tt.getQualifiedName()).to.equal("REPL_RESULT_TAB");
    expect(tt.getRowType()).to.be.instanceof(Basic.StructureType);
    expect(tt.getAccessType()).to.equal(Basic.TableAccessType.standard);
    expect(tt.getOptions().keyType).to.equal(Basic.TableKeyType.default);
    expect(tt.getOptions().primaryKey?.isUnique).to.equal(false);
  });

  it("REPLACE RESULTS inline without ALL OCCURRENCES, a structure", () => {
    const abap = `DATA t TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
    REPLACE 'ab' IN TABLE t WITH 'x' RESULTS DATA(d).`;
    const type = resolveVariable(abap, "d")?.getType();
    expect(type).to.be.instanceof(Basic.StructureType);
    expect(type?.getQualifiedName()).to.equal("REPL_RESULT");
  });

  it("inline CORRESPONDING", () => {
    const abap = `
TYPES: BEGIN OF ty_path,
         path TYPE string,
       END OF ty_path.
DATA bar TYPE ty_path.
DATA(foo) = CORRESPONDING ty_path( bar ).`;
    const identifier = resolveVariable(abap, "foo");
    expect(identifier).to.not.equal(undefined);
    expect(identifier?.getType()).to.be.instanceof(Basic.StructureType);
  });

  it("ASSIGN inline, with table expression", () => {
    const abap = `
TYPES: BEGIN OF ty_path,
  path TYPE string,
END OF ty_path.
DATA mt_table TYPE STANDARD TABLE OF ty_path WITH EMPTY KEY.
ASSIGN mt_table[ path = 'abc' ] TO FIELD-SYMBOL(<ls_row>).`;
    const identifier = resolveVariable(abap, "<ls_row>");
    expect(identifier).to.not.equal(undefined);
    expect(identifier?.getType()).to.be.instanceof(Basic.StructureType);
  });

  it("CONVERT TIME STAMP", () => {
    const abap = `
DATA foo TYPE timestamp.
CONVERT TIME STAMP foo TIME ZONE '123' INTO DATE DATA(date) TIME DATA(time).`;
    const identifier1 = resolveVariable(abap, "date");
    expect(identifier1).to.not.equal(undefined);
    expect(identifier1?.getType()).to.be.instanceof(Basic.DateType);

    const identifier2 = resolveVariable(abap, "time");
    expect(identifier2).to.not.equal(undefined);
    expect(identifier2?.getType()).to.be.instanceof(Basic.TimeType);
  });

  it("EXACT", () => {
    const abap = `
TYPES ty_bar TYPE c LENGTH 10.
DATA(fsdf) = EXACT ty_bar( |sdfs| ).`;
    const identifier = resolveVariable(abap, "fsdf");
    expect(identifier).to.not.equal(undefined);
    expect(identifier?.getType()).to.be.instanceof(Basic.CharacterType);
  });

  it("COND", () => {
    const abap = `DATA(fsdf) = COND string( WHEN 1 < 2 THEN |sdf| ).`;
    const identifier = resolveVariable(abap, "fsdf");
    expect(identifier).to.not.equal(undefined);
    expect(identifier?.getType()).to.be.instanceof(Basic.StringType);
  });

  it("COND 2", () => {
    const abap = `DATA(cond) = COND #( WHEN 1 = 2 THEN |foo| WHEN 2 = 2 THEN |bar| ).`;
    const identifier = resolveVariable(abap, "cond");
    expect(identifier).to.not.equal(undefined);
    expect(identifier?.getType()).to.be.instanceof(Basic.StringType);
  });

  it("SWITCH", () => {
    const abap = `DATA(sdf) = SWITCH string( sy-index WHEN 1 THEN 'sdfsdf' ).`;
    const identifier = resolveVariable(abap, "sdf");
    expect(identifier).to.not.equal(undefined);
    expect(identifier?.getType()).to.be.instanceof(Basic.StringType);
  });

  it("DESCRIBE TABLE inline", () => {
    const abap = `
DATA lt_table TYPE STANDARD TABLE OF string WITH EMPTY KEY.
DESCRIBE TABLE lt_table LINES DATA(lv_lines).`;
    const identifier = resolveVariable(abap, "lv_lines");
    expect(identifier).to.not.equal(undefined);
    expect(identifier?.getType()).to.be.instanceof(Basic.IntegerType);
  });

  it("DESCRIBE FIELD HELP-ID inline, string", () => {
    const abap = `
DATA lv_x TYPE c LENGTH 10.
DESCRIBE FIELD lv_x HELP-ID DATA(lv_help).`;
    expectString(resolveVariable(abap, "lv_help"));
  });

  it("DESCRIBE FIELD EDIT MASK inline, string", () => {
    const abap = `
DATA lv_x TYPE c LENGTH 10.
DESCRIBE FIELD lv_x EDIT MASK DATA(lv_mask).`;
    expectString(resolveVariable(abap, "lv_mask"));
  });

  it("DESCRIBE FIELD DECIMALS inline, i", () => {
    const abap = `
DATA lv_x TYPE p LENGTH 8 DECIMALS 2.
DESCRIBE FIELD lv_x DECIMALS DATA(lv_dec).`;
    expectInteger(resolveVariable(abap, "lv_dec"));
  });

  it("DESCRIBE FIELD OUTPUT-LENGTH inline, i", () => {
    const abap = `
DATA lv_x TYPE c LENGTH 10.
DESCRIBE FIELD lv_x OUTPUT-LENGTH DATA(lv_olen).`;
    expectInteger(resolveVariable(abap, "lv_olen"));
  });

  it("DESCRIBE FIELD TYPE, COMPONENTS and LENGTH inline", () => {
    const abap = `
DATA lv_x TYPE c LENGTH 10.
DESCRIBE FIELD lv_x TYPE DATA(lv_type) COMPONENTS DATA(lv_comp) LENGTH DATA(lv_len) IN CHARACTER MODE.`;
    expectCharacter(resolveVariable(abap, "lv_type"), 1);
    expectInteger(resolveVariable(abap, "lv_comp"));
    expectInteger(resolveVariable(abap, "lv_len"));
  });

  it("dataset statements, inline declarations", () => {
    const abap = `
DATA f TYPE string.
DATA x TYPE string.
GET DATASET f POSITION DATA(p) ATTRIBUTES DATA(a).
OPEN DATASET f FOR INPUT IN TEXT MODE ENCODING UTF-8 MESSAGE DATA(m).
READ DATASET f INTO x MAXIMUM LENGTH 10 ACTUAL LENGTH DATA(alen).
READ DATASET f INTO x LENGTH DATA(len).`;
    expectInteger(resolveVariable(abap, "p"));
    expectVoid(resolveVariable(abap, "a"));
    expectString(resolveVariable(abap, "m"));
    expectInteger(resolveVariable(abap, "alen"));
    expectInteger(resolveVariable(abap, "len"));
  });

  it("DESCRIBE FIELD, all additions inline, OUTPUT-LENGTH is not LENGTH", () => {
    const abap = `
DATA lv_x TYPE c LENGTH 10.
DESCRIBE FIELD lv_x OUTPUT-LENGTH DATA(lv_olen) EDIT MASK DATA(lv_mask) HELP-ID DATA(lv_help)
  LENGTH DATA(lv_len) IN BYTE MODE DECIMALS DATA(lv_dec) TYPE DATA(lv_type).`;
    expectInteger(resolveVariable(abap, "lv_olen"));
    expectString(resolveVariable(abap, "lv_mask"));
    expectString(resolveVariable(abap, "lv_help"));
    expectInteger(resolveVariable(abap, "lv_len"));
    expectInteger(resolveVariable(abap, "lv_dec"));
    expectCharacter(resolveVariable(abap, "lv_type"), 1);
  });

  it("FIND REGEX inline", () => {
    const abap = `
  DATA lv_path TYPE string.
  FIND REGEX |^bar$| IN lv_path SUBMATCHES DATA(lv_match).`;
    const identifier = resolveVariable(abap, "lv_match");
    expect(identifier).to.not.equal(undefined);
    expect(identifier?.getType()).to.be.instanceof(Basic.StringType);
  });

  it("MESSAGE INTO inline", () => {
    const abap = `
    MESSAGE ID sy-msgid TYPE 'S' NUMBER sy-msgno INTO DATA(lv_message) WITH sy-msgv1 sy-msgv2 sy-msgv3 sy-msgv4.`;
    const identifier = resolveVariable(abap, "lv_message");
    expect(identifier).to.not.equal(undefined);
    expect(identifier?.getType()).to.be.instanceof(Basic.StringType);
  });

  it("GET TIME STAMP inline", () => {
    const abap = `GET TIME STAMP FIELD DATA(lv_current).`;
    const identifier = resolveVariable(abap, "lv_current");
    expect(identifier).to.not.equal(undefined);
    expect(identifier?.getType()).to.be.instanceof(Basic.PackedType);
  });

  it("GET PARAMETER inline", () => {
    const abap = `GET PARAMETER ID 'FOOBAR' FIELD DATA(lv_foo).`;
    const identifier = resolveVariable(abap, "lv_foo");
    expect(identifier).to.not.equal(undefined);
    expect(identifier?.getType()).to.be.instanceof(Basic.CharacterType);
  });

  it("FIND REGEX inline, multiple submatches", () => {
    const abap = `
  DATA lv_path TYPE string.
  FIND REGEX |^bar$| IN lv_path SUBMATCHES DATA(lv_match1) DATA(lv_match2).`;
    const identifier = resolveVariable(abap, "lv_match2");
    expect(identifier).to.not.equal(undefined);
    expect(identifier?.getType()).to.be.instanceof(Basic.StringType);
  });

  it("inline RECEIVING", () => {
    const abap = `
CLASS lcl_bar DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS: moo RETURNING VALUE(val) TYPE i.
ENDCLASS.

CLASS lcl_bar IMPLEMENTATION.
  METHOD moo.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  lcl_bar=>moo( RECEIVING val = DATA(val) ).`;
    const identifier = resolveVariable(abap, "val");
    expect(identifier).to.not.equal(undefined);
    expect(identifier?.getType()).to.be.instanceof(Basic.IntegerType);
  });

  it("OCCURS 0 WITH HEADER LINE", () => {
    const abap = `DATA tab TYPE i OCCURS 0 WITH HEADER LINE.`;
    const identifier = resolveVariable(abap, "tab");
    expect(identifier).to.not.equal(undefined);
    expect(identifier?.getType()).to.be.instanceof(Basic.TableType);
  });

  it("OCCURS 0 WITH HEADER LINE, lower case", () => {
    const abap = `DATA tab TYPE i OCCURS 0 with header line.`;
    const identifier = resolveVariable(abap, "tab");
    expect(identifier).to.not.equal(undefined);
    expect(identifier?.getType()).to.be.instanceof(Basic.TableType);
    const type = identifier!.getType() as Basic.TableType;
    expect(type.isWithHeader()).to.equal(true);
  });

  it("WHEN TYPE", () => {
    const abap = `
CLASS lcl_bar DEFINITION.
ENDCLASS.
CLASS lcl_bar IMPLEMENTATION.
ENDCLASS.
DATA lo_bar TYPE REF TO lcl_bar.
CASE TYPE OF lo_bar.
  WHEN TYPE lcl_bar INTO DATA(lo_foo).
ENDCASE.`;
    const identifier = resolveVariable(abap, "lo_foo");
    expect(identifier).to.not.equal(undefined);
    expect(identifier?.getType()).to.be.instanceof(Basic.ObjectReferenceType);
  });

  it("LIKE OCCURS 0 WITH HEADER LINE", () => {
    const abap = `
    DATA line TYPE i.
    DATA tab LIKE line OCCURS 0 WITH HEADER LINE.
    `;
    const identifier = resolveVariable(abap, "tab");
    expect(identifier).to.not.equal(undefined);
    expect(identifier?.getType()).to.be.instanceof(Basic.TableType);
  });

  const zstructure1 = `
  <?xml version="1.0" encoding="utf-8"?>
  <abapGit version="v1.0.0" serializer="LCL_OBJECT_TABL" serializer_version="v1.0.0">
   <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
    <asx:values>
     <DD02V>
      <TABNAME>ZSTRUCTURE1</TABNAME>
      <DDLANGUAGE>E</DDLANGUAGE>
      <TABCLASS>INTTAB</TABCLASS>
      <DDTEXT>sdf</DDTEXT>
      <EXCLASS>1</EXCLASS>
     </DD02V>
     <DD03P_TABLE>
      <DD03P>
       <TABNAME>ZSTRUCTURE1</TABNAME>
       <FIELDNAME>FOOBAR</FIELDNAME>
       <DDLANGUAGE>E</DDLANGUAGE>
       <POSITION>0001</POSITION>
       <ADMINFIELD>0</ADMINFIELD>
       <INTTYPE>C</INTTYPE>
       <INTLEN>000004</INTLEN>
       <DATATYPE>CHAR</DATATYPE>
       <LENG>000002</LENG>
       <MASK>  CHAR</MASK>
      </DD03P>
     </DD03P_TABLE>
    </asx:values>
   </asx:abap>
  </abapGit>`;

  it("LIKE DDIC structure", () => {
    const prog = `DATA foo LIKE zstructure1-foobar.`;
    const type = runMulti(
      [{filename: "zstructure1.tabl.xml", contents: zstructure1},
        {filename: "zfoobar.prog.abap", contents: prog}],
      "foo");
    expectCharacter(type, 2);
  });

  it("TABLES", () => {
    const prog = `TABLES zstructure1.`;
    const type = runMulti(
      [{filename: "zstructure1.tabl.xml", contents: zstructure1},
        {filename: "zfoobar.prog.abap", contents: prog}],
      "zstructure1");
    expect(type?.getType()).to.be.instanceof(Basic.StructureType);
  });

  it("TABLES with star", () => {
    const prog = `TABLES *zstructure1.`;
    const type = runMulti(
      [{filename: "zstructure1.tabl.xml", contents: zstructure1},
        {filename: "zfoobar.prog.abap", contents: prog}],
      "*zstructure1");
    expect(type?.getType()).to.be.instanceof(Basic.StructureType);
  });

  it("LIKE DDIC 2", () => {
    const prog = `DATA foo LIKE zstructure1.`;
    const type = runMulti(
      [{filename: "zstructure1.tabl.xml", contents: zstructure1},
        {filename: "zfoobar.prog.abap", contents: prog}],
      "foo");
    expectStructure(type);
  });

  it("Inline VALUE table comprehension", () => {
    const abap = `
    DATA tab TYPE STANDARD TABLE OF i WITH EMPTY KEY.
    DATA(line) = VALUE #( tab[ 1 ] ).
    `;
    const identifier = resolveVariable(abap, "line");
    expect(identifier).to.not.equal(undefined);
    expect(identifier?.getType()).to.be.instanceof(Basic.IntegerType);
  });

  it("boolc inline", () => {
    const abap = `DATA(foo) = boolc( 1 = 2 ).`;
    const identifier = resolveVariable(abap, "foo");
    expect(identifier).to.not.equal(undefined);
    expect(identifier?.getType()).to.be.instanceof(Basic.StringType);
  });

  it("xsdbool inline", () => {
    const abap = `DATA(foo) = xsdbool( 1 = 2 ).`;
    const identifier = resolveVariable(abap, "foo");
    expect(identifier).to.not.equal(undefined);
    expect(identifier?.getType()).to.be.instanceof(Basic.CharacterType);
  });

  it("bit-set inline", () => {
    const abap = `DATA(foo) = bit-set( 3 ).`;
    const identifier = resolveVariable(abap, "foo");
    expect(identifier).to.not.equal(undefined);
    expect(identifier?.getType()).to.be.instanceof(Basic.XStringType);
  });

  it("boolx inline", () => {
    const abap = `DATA(foo) = boolx( bool = 1 = 2 bit = 3 ).`;
    const identifier = resolveVariable(abap, "foo");
    expect(identifier).to.not.equal(undefined);
    expect(identifier?.getType()).to.be.instanceof(Basic.XStringType);
  });

  it("FIND RESULTS inline", () => {
    const abap = `
    DATA lv_string TYPE string.
    FIND ALL OCCURRENCES OF REGEX  'bar' IN lv_string RESULTS DATA(blanks).`;
    const identifier = resolveVariable(abap, "blanks");
    expect(identifier).to.not.equal(undefined);
    expect(identifier?.getType()).to.be.instanceof(Basic.TableType);
  });

  it("FIND RESULTS inline, ALL OCCURRENCES, a standard table with the default key", () => {
    const abap = `
    DATA lv_string TYPE string.
    FIND ALL OCCURRENCES OF 'bar' IN lv_string RESULTS DATA(results).`;
    const tt = resolveVariable(abap, "results")?.getType() as Basic.TableType;
    expect(tt).to.be.instanceof(Basic.TableType);
    expect(tt.getAccessType()).to.equal(Basic.TableAccessType.standard);
    expect(tt.getOptions().keyType).to.equal(Basic.TableKeyType.default);
    expect(tt.getOptions().primaryKey?.isUnique).to.equal(false);
    const row = tt.getRowType() as Basic.StructureType;
    expect(row).to.be.instanceof(Basic.StructureType);
    const submatches = row.getComponentByName("SUBMATCHES") as Basic.TableType;
    expect(submatches).to.be.instanceof(Basic.TableType);
    expect(submatches.getAccessType()).to.equal(Basic.TableAccessType.standard);
    expect(submatches.getOptions().keyType).to.equal(Basic.TableKeyType.default);
  });

  it("FIND RESULTS inline, without FIRST OCCURRENCE or ALL OCCURRENCES, a structure", () => {
    const abap = `
    DATA lv_string TYPE string.
    FIND 'bar' IN lv_string RESULTS DATA(result).`;
    const identifier = resolveVariable(abap, "result");
    expect(identifier?.getType()).to.be.instanceof(Basic.StructureType);
  });

  it("FIND IN TABLE RESULTS inline, FIRST OCCURRENCE, a structure", () => {
    const abap = `
    DATA lt_strings TYPE STANDARD TABLE OF string WITH DEFAULT KEY.
    FIND FIRST OCCURRENCE OF 'bar' IN TABLE lt_strings RESULTS FINAL(result).`;
    const identifier = resolveVariable(abap, "result");
    expect(identifier?.getType()).to.be.instanceof(Basic.StructureType);
  });

  it("VALUE with FOR inline", () => {
    const abap = `
    TYPES ty_integers TYPE STANDARD TABLE OF i WITH EMPTY KEY.
    DATA lt_integers TYPE ty_integers.
    DATA(copy) = VALUE ty_integers( FOR lv_int IN lt_integers ( lv_int ) ).`;
    const identifier = resolveVariable(abap, "copy");
    expect(identifier).to.not.equal(undefined);
    expect(identifier?.getType()).to.be.instanceof(Basic.TableType);
  });

  it("FORM, CHANGING STRUCTURE", () => {
    const abap = `FORM foo CHANGING bar STRUCTURE sy.
    ENDFORM.`;
    const identifier = resolveVariable(abap, "bar");
    expect(identifier?.getType()).to.be.instanceof(Basic.StructureType);
  });

  it("DATA BEGIN OF, INCLUDE voided structure", () => {
    const abap = `DATA BEGIN OF stru.
    INCLUDE STRUCTURE something_void.
    DATA END OF stru.`;
    const identifier = resolveVariable(abap, "stru");
    expect(identifier?.getType()).to.be.instanceof(Basic.VoidType);
  });

  it("DATA BEGIN OF, OCCURS", () => {
    const abap = `DATA BEGIN OF tab OCCURS 10.
    DATA too TYPE c.
    DATA END OF tab.`;
    const identifier = resolveVariable(abap, "tab");
    expect(identifier?.getType()).to.be.instanceof(Basic.TableType);
  });

  it("DATA BEGIN OF, OCCURS, lower case", () => {
    const abap = `
    data: begin of tb_path occurs 10,
            path TYPE string,
          end of tb_path.`;
    const identifier = resolveVariable(abap, "tb_path");
    expect(identifier?.getType()).to.be.instanceof(Basic.TableType);
  });

  it("DATA BEGIN OF OCCURS, LIKE component with dash in its name", () => {
    const abap = `
DATA: BEGIN OF t01 OCCURS 100,
        bkpf-belnr(10) TYPE c,
      END OF t01.
DATA: BEGIN OF t01err OCCURS 10,
        bkpf-belnr LIKE t01-bkpf-belnr,
      END OF t01err.`;
    const identifier = resolveVariable(abap, "t01err");
    expect(identifier?.getType()).to.be.instanceof(Basic.TableType);
    const row = (identifier!.getType() as Basic.TableType).getRowType();
    expect(row).to.be.instanceof(Basic.StructureType);
    const component = (row as Basic.StructureType).getComponentByName("bkpf-belnr");
    expect(component).to.be.instanceof(Basic.CharacterType);
    expect((component as Basic.CharacterType).getLength()).to.equal(10);
  });

  it("DATA BEGIN OF OCCURS, INCLUDE voided structure", () => {
    const abap = `DATA BEGIN OF tables_tab OCCURS 10.
    INCLUDE STRUCTURE something_void.
    DATA END OF tables_tab.`;
    const identifier = resolveVariable(abap, "tables_tab");
    expect(identifier?.getType()).to.be.instanceof(Basic.TableType);
  });

  it("DATA BEGIN OF, OCCURS", () => {
    const abap = `
TYPES: BEGIN OF ty_bar,
         sdf TYPE c LENGTH 1,
       END OF ty_bar.

DATA BEGIN OF stru.
INCLUDE TYPE ty_bar.
DATA END OF stru.`;
    const identifier = resolveVariable(abap, "stru");
    expect(identifier?.getType()).to.be.instanceof(Basic.StructureType);
    const type = identifier!.getType() as Basic.StructureType;
    expect(type.getComponents().length).to.equal(1);
  });

  it("table with header line", () => {
    const abap = `
TYPES: BEGIN OF ty_structure,
         bar TYPE string,
       END OF ty_structure.
DATA bar TYPE TABLE OF ty_structure WITH HEADER LINE.`;
    const identifier = resolveVariable(abap, "bar");
    const type = identifier?.getType();
    expect(type).to.be.instanceof(Basic.TableType);
    const tt = type as Basic.TableType;
    expect(tt.isWithHeader()).to.equal(true);
  });

  it("table with header line, OCCURS", () => {
    const abap = `
TYPES: BEGIN OF ty_log,
         msgv1 TYPE string,
       END OF ty_log.
DATA joblog TYPE ty_log OCCURS 0 WITH HEADER LINE.`;
    const identifier = resolveVariable(abap, "joblog");
    const type = identifier?.getType();
    expect(type).to.be.instanceof(Basic.TableType);
    const tt = type as Basic.TableType;
    expect(tt.isWithHeader()).to.equal(true);
  });

  it("LIKE refering to header line typing", () => {
    const abap = `
TYPES: BEGIN OF ty_type,
         foo TYPE string,
       END OF ty_type.
DATA tab TYPE TABLE OF ty_type WITH HEADER LINE.
DATA moo LIKE tab-foo.`;
    const identifier = resolveVariable(abap, "moo");
    const type = identifier?.getType();
    expect(type).to.be.instanceof(Basic.StringType);
  });

  it("constant with value from interface", () => {
    const abap = `
INTERFACE lif_bar.
  CONSTANTS sdf TYPE c LENGTH 1 VALUE 'a'.
ENDINTERFACE.
CONSTANTS something TYPE c LENGTH 1 VALUE lif_bar=>sdf.`;
    const identifier = resolveVariable(abap, "something");
    const type = identifier?.getType();
    expect(type).to.be.instanceof(Basic.CharacterType);
  });

  it("dereference data reference via star", () => {
    const abap = `
TYPES: BEGIN OF ty_bar,
         int TYPE i,
       END OF ty_bar.
DATA ref TYPE REF TO ty_bar.
DATA(sdf) = ref->*-int.`;
    const identifier = resolveVariable(abap, "sdf");
    const type = identifier?.getType();
    expect(type).to.be.instanceof(Basic.IntegerType);
  });

  it("FORM, USING TYPE TABLE, generic standard table", () => {
    const abap = `FORM foobar USING tab TYPE TABLE.
    ENDFORM.`;
    const identifier = resolveVariable(abap, "tab");
    expect(identifier?.getType()).to.be.instanceof(Basic.TableType);
  });

  it("FORM, CHANGING STRUCTURE", () => {
    const abap = `FORM foobar CHANGING tab TYPE ANY TABLE.
    ENDFORM.`;
    const identifier = resolveVariable(abap, "tab");
    expect(identifier?.getType()).to.be.instanceof(Basic.TableType);
  });

  it("loop at ANY TABLE, inline field symbol is typed data", () => {
    const abap = `
    FIELD-SYMBOLS <tab> TYPE ANY TABLE.
    LOOP AT <tab> ASSIGNING FIELD-SYMBOL(<sdf>).
    ENDLOOP.`;
    const identifier = resolveVariable(abap, "<sdf>");
    expect(identifier?.getType()).to.be.instanceof(Basic.DataType);
  });

  it("data reference via NEW", () => {
    const abap = `DATA(sdf) = NEW abap_bool( abap_true ).`;
    const identifier = resolveVariable(abap, "sdf");
    expect(identifier?.getType()).to.be.instanceof(Basic.DataReference);
  });

  it("DATA like table body", () => {
    const abap = `
    DATA int TYPE i.
    RANGES foo FOR int.
    DATA bar LIKE foo[].`;
    const identifier = resolveVariable(abap, "bar");
    const type = identifier?.getType();
    expect(type).to.be.instanceof(Basic.TableType);
    expect((type as Basic.TableType).isWithHeader()).to.equal(false);
  });

  it("DATA with old style length", () => {
    const abap = `DATA foo(15).`;
    const identifier = resolveVariable(abap, "foo");
    const type = identifier?.getType();
    expect(type).to.be.instanceof(Basic.CharacterType);
    expect((type as Basic.CharacterType).getLength()).to.equal(15);
  });

  it("Basic FILTER", () => {
    const abap = `
    TYPES ty_tab TYPE SORTED TABLE OF i WITH NON-UNIQUE DEFAULT KEY.
    DATA table TYPE ty_tab.
    DATA(res) = FILTER ty_tab( table WHERE table_line = 1 ).`;
    const identifier = resolveVariable(abap, "res");
    const type = identifier?.getType();
    expect(type).to.be.instanceof(Basic.TableType);
  });

  it("DATA TYPE int8", () => {
    const abap = "DATA foo TYPE int8.";
    const identifier = resolveVariable(abap, "foo");
    expect(identifier).to.not.equal(undefined);
    expect(identifier!.getType()).to.be.instanceof(Basic.Integer8Type);
  });

  it("DATA TYPE utclong", () => {
    const abap = "DATA foo TYPE utclong.";
    const identifier = resolveVariable(abap, "foo");
    expect(identifier).to.not.equal(undefined);
    expect(identifier!.getType()).to.be.instanceof(Basic.UTCLongType);
  });

  it("decfloat34", () => {
    const abap = `DATA my_decfloat34 TYPE decfloat34.`;
    const identifier = resolveVariable(abap, "my_decfloat34");
    expect(identifier).to.not.equal(undefined);
    expect(identifier!.getType()).to.be.instanceof(Basic.DecFloat34Type);
  });

  it("decfloat16", () => {
    const abap = `DATA my_decfloat16 TYPE decfloat16.`;
    const identifier = resolveVariable(abap, "my_decfloat16");
    expect(identifier).to.not.equal(undefined);
    expect(identifier!.getType()).to.be.instanceof(Basic.DecFloat16Type);
  });

  it("DDIC TTYP", () => {
    const dtel = `
<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_TTYP" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD40V>
    <TYPENAME>ZAG_UNIT_TEST_TT</TYPENAME>
    <DDLANGUAGE>E</DDLANGUAGE>
    <ROWTYPE>TADIR</ROWTYPE>
    <ROWKIND>S</ROWKIND>
    <DATATYPE>STRU</DATATYPE>
    <ACCESSMODE>T</ACCESSMODE>
    <KEYDEF>D</KEYDEF>
    <KEYKIND>N</KEYKIND>
    <DDTEXT>unit test</DDTEXT>
   </DD40V>
  </asx:values>
 </asx:abap>
</abapGit>`;
    const prog = `DATA foo TYPE LINE OF zag_unit_test_tt.`;
    const type = runMulti(
      [{filename: "zag_unit_test_tt.ttyp.xml", contents: dtel},
        {filename: "zfoobar.prog.abap", contents: prog}],
      "foo");
    expect(type?.getType()).to.be.instanceof(Basic.VoidType);
  });

  it("FIND REGEX inline", () => {
    const abap = `FIND REGEX 'sdf' IN 'sdf' MATCH OFFSET DATA(lv_offset) MATCH LENGTH DATA(lv_length) SUBMATCHES DATA(lv_bar).`;
    {
      const identifier = resolveVariable(abap, "lv_offset");
      expect(identifier).to.not.equal(undefined);
      expect(identifier?.getType()).to.be.instanceof(Basic.IntegerType);
    }
    {
      const identifier = resolveVariable(abap, "lv_length");
      expect(identifier).to.not.equal(undefined);
      expect(identifier?.getType()).to.be.instanceof(Basic.IntegerType);
    }
    {
      const identifier = resolveVariable(abap, "lv_bar");
      expect(identifier).to.not.equal(undefined);
      expect(identifier?.getType()).to.be.instanceof(Basic.StringType);
    }
  });

  it("Infer REF type", () => {
    const abap = `
    DATA lv_xyz TYPE abap_bool.
    DATA(lr_data) = REF #( lv_xyz ).`;
    const identifier = resolveVariable(abap, "lr_data");
    expect(identifier).to.not.equal(undefined);
    expect(identifier!.getType()).to.be.instanceof(Basic.DataReference);
  });

  it("Chained statment", () => {
    const abap = `
  CLASS lcl DEFINITION.
    PUBLIC SECTION.
      DATA moo TYPE i.
      METHODS bar RETURNING VALUE(ref) TYPE REF TO lcl.
  ENDCLASS.
  CLASS lcl IMPLEMENTATION.
    METHOD bar.
    ENDMETHOD.
  ENDCLASS.

  START-OF-SELECTION.
    DATA(sdf) = NEW lcl( )->bar( )->moo.`;
    const identifier = resolveVariable(abap, "sdf");
    expect(identifier).to.not.equal(undefined);
    expect(identifier!.getType()).to.be.instanceof(Basic.IntegerType);
  });

  it("SIMPLE", () => {
    const abap = `
    FIELD-SYMBOLS <bar> TYPE simple.`;
    const identifier = resolveVariable(abap, "<bar>");
    expect(identifier).to.not.equal(undefined);
    expect(identifier?.getType()).to.equal(Basic.SimpleType.get());
  });

  it("TABLE", () => {
    const abap = `
    FIELD-SYMBOLS <bar> TYPE table.`;
    const identifier = resolveVariable(abap, "<bar>");
    expect(identifier).to.not.equal(undefined);
    expect(identifier?.getType()).to.be.instanceof(Basic.TableType);
  });

  it("C Pointer", () => {
    const abap = `
  DATA bar TYPE %_c_pointer.`;
    const identifier = resolveVariable(abap, "bar");
    expect(identifier).to.not.equal(undefined);
    expect(identifier?.getType()).to.be.instanceof(Basic.HexType);
  });

  it("DATA tab TYPE SORTED TABLE OF i WITH UNIQUE KEY table_line.", () => {
    const abap = `DATA tab TYPE SORTED TABLE OF i WITH UNIQUE KEY table_line.`;
    const identifier = resolveVariable(abap, "tab");
    expect(identifier).to.not.equal(undefined);
    expect(identifier?.getType()).to.be.instanceof(Basic.TableType);
    const type = identifier!.getType() as Basic.TableType;
    expect(type.isWithHeader()).to.equal(false);
    expect(type.getOptions().primaryKey?.keyFields).to.have.all.members(["TABLE_LINE"]);
  });

  it("table, two key fields", () => {
    const abap = `
TYPES: BEGIN OF type,
         int  TYPE i,
         char TYPE c LENGTH 4,
       END OF type.
DATA tab TYPE SORTED TABLE OF type WITH UNIQUE KEY int char.`;
    const identifier = resolveVariable(abap, "tab");
    expect(identifier).to.not.equal(undefined);
    expect(identifier?.getType()).to.be.instanceof(Basic.TableType);
    const type = identifier!.getType() as Basic.TableType;
    expect(type.isWithHeader()).to.equal(false);
    expect(type.getOptions().primaryKey?.keyFields).to.have.all.members(["INT", "CHAR"]);
  });

  it("type from type group", () => {
    const typegroup = `
TYPES: BEGIN OF abap_componentdescr,
         name TYPE string,
       END OF abap_componentdescr.`;
    const prog = `CONSTANTS c_val TYPE abap_componentdescr-name VALUE 'sdf'.`;
    const type = runMulti(
      [{filename: "abap.type.abap", contents: typegroup},
        {filename: "zfoobar.prog.abap", contents: prog}],
      "c_val");
    expect(type).to.not.equal(undefined);
    expect(type!.getType()).to.be.instanceof(Basic.StringType);
  });

  it("DECFLOAT", () => {
    const abap = `FIELD-SYMBOLS <moo> TYPE decfloat.`;
    const identifier = resolveVariable(abap, "<moo>");
    expect(identifier).to.not.equal(undefined);
    expect(identifier?.getType()).to.be.instanceof(Basic.DecFloatType);
  });

  it("type from type group, should have qualified name", () => {
    const typegroup = `
TYPES abap_foo TYPE c LENGTH 10.`;
    const prog = `DATA val TYPE abap_foo.`;
    const type = runMulti(
      [{filename: "abap.type.abap", contents: typegroup},
        {filename: "zfoobar.prog.abap", contents: prog}],
      "val");
    expect(type).to.not.equal(undefined);
    expect(type!.getType()).to.be.instanceof(Basic.CharacterType);
    expect(type!.getType().getQualifiedName()).to.equal("abap_foo");
  });

  it("table, LIKE SORTED", () => {
    const abap = `
DATA foo TYPE i.
DATA tab LIKE SORTED TABLE OF foo WITH UNIQUE KEY table_line.`;
    const identifier = resolveVariable(abap, "tab");
    expect(identifier).to.not.equal(undefined);
    expect(identifier?.getType()).to.be.instanceof(Basic.TableType);
    const type = identifier!.getType() as Basic.TableType;
    expect(type.isWithHeader()).to.equal(false);
    expect(type.getOptions().primaryKey?.isUnique).to.equal(true);
    expect(type.getOptions().primaryKey?.type).to.equal(TableAccessType.sorted);
  });

  it("table, secondary key", () => {
    const abap = `
TYPES: BEGIN OF ty_node,
    name  TYPE string,
    index TYPE i,
  END OF ty_node.
DATA tab TYPE SORTED TABLE OF ty_node
  WITH UNIQUE KEY name
  WITH NON-UNIQUE SORTED KEY array_index COMPONENTS index.`;

    const identifier = resolveVariable(abap, "tab");
    expect(identifier).to.not.equal(undefined);
    expect(identifier?.getType()).to.be.instanceof(Basic.TableType);
    const type = identifier!.getType() as Basic.TableType;

    expect(type.isWithHeader()).to.equal(false);
    expect(type.getOptions().primaryKey?.keyFields).to.have.all.members(["NAME"]);

    const secondary = type.getOptions().secondary;
    expect(secondary?.length).to.equal(1);
    expect(secondary![0].name).to.equal("array_index");
    expect(secondary![0].type).to.equal(TableAccessType.sorted);
    expect(secondary![0].isUnique).to.equal(false);
    expect(secondary![0].keyFields).to.have.all.members(["INDEX"]);
  });

  it("DATA TYPE string", () => {
    const abap = `DATA: BEGIN OF gs_test_data,
    text       TYPE string VALUE 'foo',
    empty_text TYPE string VALUE '',
  END OF gs_test_data.`;
    const identifier = resolveVariable(abap, "gs_test_data");
    expect(identifier).to.not.equal(undefined);
    const obj = identifier?.getValue() as any;
    expect(obj?.text).to.equal("'foo'");
  });

  it("DATA BEGIN, should not have value", () => {
    const abap = `
  DATA: BEGIN OF ms_db,
          foo TYPE string,
        END OF ms_db.`;
    const identifier = resolveVariable(abap, "ms_db");
    expect(identifier).to.not.equal(undefined);
    const obj = identifier?.getValue() as any;
    expect(obj).to.equal(undefined);
  });

  it("table INITIAL SIZE", () => {
    const abap = `DATA tab TYPE STANDARD TABLE OF i WITH DEFAULT KEY INITIAL SIZE 10.`;
    const tt = resolveVariable(abap, "tab")?.getType() as Basic.TableType;
    expect(tt.getOptions().initialSize).to.equal(10);
  });

  it("table INITIAL SIZE, after a key with components", () => {
    const abap = `
TYPES: BEGIN OF ty, a TYPE i, END OF ty.
DATA tab TYPE SORTED TABLE OF ty WITH UNIQUE KEY primary_key COMPONENTS a INITIAL SIZE 0.`;
    const tt = resolveVariable(abap, "tab")?.getType() as Basic.TableType;
    expect(tt.getOptions().initialSize).to.equal(0);
  });

  it("table INITIAL SIZE, RANGE OF", () => {
    const abap = `DATA tab TYPE RANGE OF i INITIAL SIZE 5.`;
    const tt = resolveVariable(abap, "tab")?.getType() as Basic.TableType;
    expect(tt.getOptions().initialSize).to.equal(5);
  });

  const initialSizes: [string, number][] = [
    ["'05'", 5],
    ["`7`", 7],
    ["''", 0],
    ["'1' & '2'", 12],
    ["k", 6],
    ["cs-n", 8],
    ["numc", 12],
  ];
  for (const [size, expected] of initialSizes) {
    it(`table INITIAL SIZE ${size}`, () => {
      const abap = `
CONSTANTS k TYPE i VALUE 6.
CONSTANTS numc TYPE n LENGTH 3 VALUE '012'.
CONSTANTS: BEGIN OF cs, n TYPE i VALUE 8, END OF cs.
DATA tab TYPE STANDARD TABLE OF i WITH DEFAULT KEY INITIAL SIZE ${size}.`;
      const tt = resolveVariable(abap, "tab")?.getType() as Basic.TableType;
      expect(tt.getOptions().initialSize).to.equal(expected);
    });
  }

  it("table without INITIAL SIZE", () => {
    const abap = `DATA tab TYPE STANDARD TABLE OF i WITH DEFAULT KEY.`;
    const tt = resolveVariable(abap, "tab")?.getType() as Basic.TableType;
    expect(tt.getOptions().initialSize).to.equal(undefined);
  });

  it("table OCCURS n, initial size", () => {
    const abap = `DATA tab TYPE i OCCURS 10.`;
    const tt = resolveVariable(abap, "tab")?.getType() as Basic.TableType;
    expect(tt).to.be.instanceof(Basic.TableType);
    expect(tt.getOptions().initialSize).to.equal(10);
  });

  it("table OCCURS n, implicit type, initial size", () => {
    const abap = `DATA tab OCCURS 3.`;
    const tt = resolveVariable(abap, "tab")?.getType() as Basic.TableType;
    expect(tt).to.be.instanceof(Basic.TableType);
    expect(tt.getOptions().initialSize).to.equal(3);
  });

  it("table OCCURS n, LIKE, initial size", () => {
    const abap = `
DATA foo TYPE i.
DATA tab LIKE foo OCCURS 7.`;
    const tt = resolveVariable(abap, "tab")?.getType() as Basic.TableType;
    expect(tt).to.be.instanceof(Basic.TableType);
    expect(tt.getOptions().initialSize).to.equal(7);
  });

  it("table OCCURS n, LIKE LINE OF, initial size", () => {
    const abap = `
DATA foo TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
DATA tab LIKE LINE OF foo OCCURS 0 WITH HEADER LINE.`;
    const tt = resolveVariable(abap, "tab")?.getType() as Basic.TableType;
    expect(tt).to.be.instanceof(Basic.TableType);
    expect(tt.getOptions().initialSize).to.equal(0);
  });

  it("table OCCURS n, TYPES, initial size", () => {
    const abap = `
TYPES ty TYPE i OCCURS 5.
DATA tab TYPE ty.`;
    const tt = resolveVariable(abap, "tab")?.getType() as Basic.TableType;
    expect(tt).to.be.instanceof(Basic.TableType);
    expect(tt.getOptions().initialSize).to.equal(5);
  });

  it("table OCCURS n, DATA BEGIN OF, initial size", () => {
    const abap = `DATA: BEGIN OF itab OCCURS 20, a TYPE i, END OF itab.`;
    const tt = resolveVariable(abap, "itab")?.getType() as Basic.TableType;
    expect(tt).to.be.instanceof(Basic.TableType);
    expect(tt.getOptions().initialSize).to.equal(20);
  });

  it("table OCCURS n, STATICS BEGIN OF, initial size", () => {
    const abap = `
    FORM foo.
      STATICS: BEGIN OF st_rows OCCURS 4, a TYPE i, END OF st_rows.
    ENDFORM.`;
    const reg = new Registry().addFile(new MemoryFile("zfoobar.prog.abap", abap)).parse();
    const scope = new SyntaxLogic(reg, reg.getFirstObject() as ABAPObject).run().spaghetti
      .lookupPosition(new Position(3, 7), "zfoobar.prog.abap");
    const tt = scope?.findVariable("st_rows")?.getType() as Basic.TableType;
    expect(tt).to.be.instanceof(Basic.TableType);
    expect(tt.getOptions().initialSize).to.equal(4);
  });

  it("table OCCURS with a field, initial size not known statically", () => {
    const abap = `
CONSTANTS lc_size TYPE i VALUE 10.
DATA: BEGIN OF itab OCCURS lc_size, a TYPE i, END OF itab.`;
    const tt = resolveVariable(abap, "itab")?.getType() as Basic.TableType;
    expect(tt).to.be.instanceof(Basic.TableType);
    expect(tt.getOptions().initialSize).to.equal(undefined);
  });

  it("table DEFAULT KEY", () => {
    const abap = `
    TYPES: BEGIN OF ts_field,
             name  TYPE string,
             value TYPE string,
           END OF ts_field.
    DATA lt_fields TYPE STANDARD TABLE OF ts_field WITH DEFAULT KEY.`;
    const identifier = resolveVariable(abap, "lt_fields");
    expect(identifier).to.not.equal(undefined);
    const tt = identifier?.getType() as Basic.TableType;
    expect(tt.getOptions().keyType).to.equal(Basic.TableKeyType.default);
  });

  it("table EMPTY KEY", () => {
    const abap = `
    TYPES: BEGIN OF ts_field,
             name  TYPE string,
             value TYPE string,
           END OF ts_field.
    DATA lt_fields TYPE STANDARD TABLE OF ts_field WITH EMPTY KEY.`;
    const identifier = resolveVariable(abap, "lt_fields");
    expect(identifier).to.not.equal(undefined);
    const tt = identifier?.getType() as Basic.TableType;
    expect(tt.getOptions().keyType).to.equal(Basic.TableKeyType.empty);
  });

  it("table without key, DATA gets the standard key", () => {
    const abap = `
    TYPES: BEGIN OF ty_row,
             k TYPE i,
             v TYPE string,
           END OF ty_row.
    DATA lt_rows TYPE STANDARD TABLE OF ty_row.`;
    const tt = resolveVariable(abap, "lt_rows")?.getType() as Basic.TableType;
    expect(tt.getOptions().keyType).to.equal(Basic.TableKeyType.default);
    expect(tt.getOptions().primaryKey?.isUnique).to.equal(false);
  });

  it("table type with generic key, DATA gets the standard key", () => {
    const abap = `
    TYPES: BEGIN OF ty_row,
             k TYPE i,
             v TYPE string,
           END OF ty_row.
    TYPES ty_generic TYPE STANDARD TABLE OF ty_row.
    DATA lt_rows TYPE ty_generic.`;
    const tt = resolveVariable(abap, "lt_rows")?.getType() as Basic.TableType;
    expect(tt.getOptions().keyType).to.equal(Basic.TableKeyType.default);
  });

  it("table without key, STATICS gets the standard key", () => {
    const abap = `
    FORM foo.
      STATICS st_rows TYPE TABLE OF i.
    ENDFORM.`;
    const reg = new Registry().addFile(new MemoryFile("zfoobar.prog.abap", abap)).parse();
    const scope = new SyntaxLogic(reg, reg.getFirstObject() as ABAPObject).run().spaghetti
      .lookupPosition(new Position(3, 7), "zfoobar.prog.abap");
    const tt = scope?.findVariable("st_rows")?.getType() as Basic.TableType;
    expect(tt.getOptions().keyType).to.equal(Basic.TableKeyType.default);
  });

  it("table without key, TYPES keeps the generic key", () => {
    const abap = `
    TYPES ty_generic TYPE STANDARD TABLE OF i.
    DATA lt_rows TYPE STANDARD TABLE OF i WITH NON-UNIQUE KEY table_line.`;
    const reg = new Registry().addFile(new MemoryFile("zfoobar.prog.abap", abap)).parse();
    const scope = new SyntaxLogic(reg, reg.getFirstObject() as ABAPObject).run().spaghetti
      .lookupPosition(new Position(1, 1), "zfoobar.prog.abap");
    const tt = scope?.findType("ty_generic")?.getType() as Basic.TableType;
    expect(tt.getOptions().keyType).to.equal(Basic.TableKeyType.user);
    const user = resolveVariable(abap, "lt_rows")?.getType() as Basic.TableType;
    expect(user.getOptions().keyType).to.equal(Basic.TableKeyType.user);
    expect(user.getOptions().primaryKey?.keyFields).to.deep.equal(["TABLE_LINE"]);
  });

  it("dictionary table type with empty key", () => {
    const ttyp = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_TTYP" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD40V>
    <TYPENAME>ZEMPTY_KEY</TYPENAME>
    <ROWTYPE>INT4</ROWTYPE>
    <ROWKIND>E</ROWKIND>
    <DATATYPE>INT4</DATATYPE>
    <ACCESSMODE>T</ACCESSMODE>
    <KEYDEF>E</KEYDEF>
    <KEYKIND>G</KEYKIND>
   </DD40V>
  </asx:values>
 </asx:abap>
</abapGit>`;
    const abap = `DATA lt_rows TYPE zempty_key.`;
    const identifier = runMulti([
      {filename: "zempty_key.ttyp.xml", contents: ttyp},
      {filename: "zfoobar.prog.abap", contents: abap}], "lt_rows");
    const tt = identifier?.getType() as Basic.TableType;
    expect(tt.getOptions().keyType).to.equal(Basic.TableKeyType.empty);
  });

  it("float!", () => {
    const abap = `DATA(lower_mask) = 2 ** 2.`;
    const identifier = resolveVariable(abap, "lower_mask");
    expect(identifier).to.not.equal(undefined);
    expect(identifier!.getType()).to.be.instanceof(Basic.FloatType);
  });

  it("another float", () => {
    const abap = `DATA val1 TYPE i.
DATA val2 TYPE i.
DATA(lower_mask) = val1 ** val2.`;
    const identifier = resolveVariable(abap, "lower_mask");
    expect(identifier).to.not.equal(undefined);
    expect(identifier!.getType()).to.be.instanceof(Basic.FloatType);
  });

  it("more float1", () => {
    const abap = `DATA val1 TYPE i.
DATA val2 TYPE f.
DATA(lower_mask) = val1 + val2.`;
    const identifier = resolveVariable(abap, "lower_mask");
    expect(identifier).to.not.equal(undefined);
    expect(identifier!.getType()).to.be.instanceof(Basic.FloatType);
  });

  it("more float2", () => {
    const abap = `DATA val1 TYPE f.
DATA val2 TYPE i.
DATA(lower_mask) = val1 + val2.`;
    const identifier = resolveVariable(abap, "lower_mask");
    expect(identifier).to.not.equal(undefined);
    expect(identifier!.getType()).to.be.instanceof(Basic.FloatType);
  });

  it("more float3", () => {
    const abap = `DATA val1 TYPE f.
DATA val2 TYPE f.
DATA(lower_mask) = val1 + val2.`;
    const identifier = resolveVariable(abap, "lower_mask");
    expect(identifier).to.not.equal(undefined);
    expect(identifier!.getType()).to.be.instanceof(Basic.FloatType);
  });

  it("arithmetic, a character literal does not become the result type", () => {
    // the calculation type of an arithmetic expression is the most general of
    // the operand types; an operand of type c is converted into it
    const abap = `DATA val TYPE f.
DATA(res) = val * '0.25'.`;
    const identifier = resolveVariable(abap, "res");
    expect(identifier).to.not.equal(undefined);
    expect(identifier!.getType()).to.be.instanceof(Basic.FloatType);
  });

  it("arithmetic, a character variable does not become the result type", () => {
    const abap = `DATA val TYPE f.
DATA cha TYPE c LENGTH 10.
DATA(res) = val * cha.`;
    const identifier = resolveVariable(abap, "res");
    expect(identifier).to.not.equal(undefined);
    expect(identifier!.getType()).to.be.instanceof(Basic.FloatType);
  });

  it("arithmetic, an integer and a character literal give packed", () => {
    const abap = `DATA val TYPE i.
DATA(res) = val * '0.25'.`;
    const identifier = resolveVariable(abap, "res");
    expect(identifier).to.not.equal(undefined);
    expect(identifier!.getType()).to.be.instanceof(Basic.PackedType);
  });

  it("arithmetic, packed stays packed next to a character literal", () => {
    const abap = `DATA val TYPE p LENGTH 8 DECIMALS 2.
DATA(res) = val * '0.25'.`;
    const identifier = resolveVariable(abap, "res");
    expect(identifier).to.not.equal(undefined);
    expect(identifier!.getType()).to.be.instanceof(Basic.PackedType);
  });

  it("arithmetic, the most general operand wins", () => {
    const abap = `DATA int TYPE i.
DATA flo TYPE f.
DATA(res) = int + flo.`;
    const identifier = resolveVariable(abap, "res");
    expect(identifier).to.not.equal(undefined);
    expect(identifier!.getType()).to.be.instanceof(Basic.FloatType);
  });

  it("arithmetic, float and packed gives float in either order", () => {
    const abap = `DATA pac TYPE p LENGTH 8 DECIMALS 2.
DATA flo TYPE f.
DATA(one) = pac * flo.
DATA(two) = flo * pac.`;
    expect(resolveVariable(abap, "one")!.getType()).to.be.instanceof(Basic.FloatType);
    expect(resolveVariable(abap, "two")!.getType()).to.be.instanceof(Basic.FloatType);
  });

  it("arithmetic, the difference of two dates is a number of days, not a date", () => {
    // date and time operands count as numbers in the calculation type
    const abap = `DATA lv_start TYPE d VALUE '20260105'.
DATA lv_end TYPE d VALUE '20260320'.
DATA(lv_between) = lv_end - lv_start.`;
    expect(resolveVariable(abap, "lv_between")!.getType()).to.be.instanceof(Basic.IntegerType);
  });

  it("arithmetic, the sum of two dates is a number, not a date", () => {
    const abap = `DATA lv_start TYPE d.
DATA lv_end TYPE d.
DATA(lv_sum) = lv_start + lv_end.`;
    expect(resolveVariable(abap, "lv_sum")!.getType()).to.be.instanceof(Basic.IntegerType);
  });

  it("arithmetic, a date plus an integer is an integer", () => {
    const abap = `DATA lv_start TYPE d.
DATA(lv_later) = lv_start + 31.`;
    expect(resolveVariable(abap, "lv_later")!.getType()).to.be.instanceof(Basic.IntegerType);
  });

  it("arithmetic, the difference of two times is a number of seconds, not a time", () => {
    const abap = `DATA lv_from TYPE t.
DATA lv_to TYPE t.
DATA(lv_seconds) = lv_to - lv_from.`;
    expect(resolveVariable(abap, "lv_seconds")!.getType()).to.be.instanceof(Basic.IntegerType);
  });

  it("arithmetic, sy-datum minus a date is a number", () => {
    const abap = `DATA lv_start TYPE d.
DATA(lv_days) = sy-datum - lv_start.`;
    expect(resolveVariable(abap, "lv_days")!.getType()).to.be.instanceof(Basic.IntegerType);
  });

  it("arithmetic, a date and a float give a float", () => {
    const abap = `DATA lv_start TYPE d.
DATA lv_f TYPE f.
DATA(lv_res) = lv_start * lv_f.`;
    expect(resolveVariable(abap, "lv_res")!.getType()).to.be.instanceof(Basic.FloatType);
  });

  it("arithmetic, a date and a packed number give packed", () => {
    const abap = `DATA lv_start TYPE d.
DATA lv_p TYPE p LENGTH 8 DECIMALS 2.
DATA(lv_res) = lv_start + lv_p.`;
    expect(resolveVariable(abap, "lv_res")!.getType()).to.be.instanceof(Basic.PackedType);
  });

  it("arithmetic, a date and a character literal give packed", () => {
    // the character operand counts as p, measured on a system: P(8,0)
    const abap = `DATA lv_start TYPE d.
DATA(lv_res) = lv_start + '5'.`;
    expect(resolveVariable(abap, "lv_res")!.getType()).to.be.instanceof(Basic.PackedType);
  });

  it("arithmetic, a time and a string give packed", () => {
    const abap = `DATA lv_from TYPE t.
DATA lv_str TYPE string.
DATA(lv_res) = lv_str - lv_from.`;
    expect(resolveVariable(abap, "lv_res")!.getType()).to.be.instanceof(Basic.PackedType);
  });

  it("arithmetic, a date, a character literal and a float give a float", () => {
    const abap = `DATA lv_start TYPE d.
DATA lv_f TYPE f.
DATA(lv_res) = lv_start + '5' + lv_f.`;
    expect(resolveVariable(abap, "lv_res")!.getType()).to.be.instanceof(Basic.FloatType);
  });

  it("arithmetic, a declared date target stays a date", () => {
    const abap = `DATA lv_start TYPE d.
DATA lv_x TYPE d.
lv_x = lv_start + 31.`;
    expect(resolveVariable(abap, "lv_x")!.getType()).to.be.instanceof(Basic.DateType);
  });

  it("no arithmetic, an inline copy of a time stays a time", () => {
    const abap = `DATA lv_from TYPE t.
DATA(lv_copy) = lv_from.`;
    expect(resolveVariable(abap, "lv_copy")!.getType()).to.be.instanceof(Basic.TimeType);
  });

  it("concatenation is not arithmetic, a character result stays character", () => {
    const abap = `DATA cha TYPE c LENGTH 10.
DATA(res) = cha && cha.`;
    const identifier = resolveVariable(abap, "res");
    expect(identifier).to.not.equal(undefined);
    expect(identifier!.getType()).to.be.instanceof(Basic.StringType);
  });

  it("%_NEWLINE", () => {
    const identifier = resolveVariable("", "%_NEWLINE");
    expect(identifier).to.not.equal(undefined);
    expect(identifier!.getType()).to.be.instanceof(Basic.CharacterType);
    expect(identifier?.getValue()).to.equal("\n");
  });

  it("cursor", () => {
    const abap = `DATA c TYPE cursor.`;
    const identifier = resolveVariable(abap, "c");
    expect(identifier).to.not.equal(undefined);
    expect(identifier!.getType()).to.be.instanceof(Basic.IntegerType);
  });

  it("inline DATA from frac( f ) is a float", () => {
    const type = resolveVariable(`DATA time TYPE f.
  DATA(phase) = frac( time ).`, "phase")?.getType();
    expect(type).to.be.instanceof(Basic.FloatType);
  });

  it("inline DATA from abs( f ) is a float", () => {
    const type = resolveVariable(`DATA dist TYPE f.
  DATA(d) = abs( dist ).`, "d")?.getType();
    expect(type).to.be.instanceof(Basic.FloatType);
  });

  it("inline DATA from frac( i ) stays an integer", () => {
    const type = resolveVariable(`DATA n TYPE i.
  DATA(r) = frac( n ).`, "r")?.getType();
    expect(type).to.be.instanceof(Basic.IntegerType);
  });

  it("inline DATA from ceil( p ) is packed", () => {
    const type = resolveVariable(`DATA amount TYPE p LENGTH 10 DECIMALS 2.
  DATA(r) = ceil( amount ).`, "r")?.getType();
    expect(type).to.be.instanceof(Basic.PackedType);
  });

  it("inline DATA from a substring of a date is numeric text", () => {
    const type = resolveVariable(`DATA date TYPE d.
  DATA(year) = date(4).`, "year")?.getType();
    expect(type).to.be.instanceof(Basic.NumericType);
    expect((type as Basic.NumericType).getLength()).to.equal(4);
  });

  it("inline DATA from a substring of a time is numeric text", () => {
    const type = resolveVariable(`DATA time TYPE t.
  DATA(minute) = time+2(2).`, "minute")?.getType();
    expect(type).to.be.instanceof(Basic.NumericType);
    expect((type as Basic.NumericType).getLength()).to.equal(2);
  });

  it("inline DATA from a substring of numeric text, offset only", () => {
    const type = resolveVariable(`DATA num TYPE n LENGTH 10.
  DATA(tail) = num+6.`, "tail")?.getType();
    expect(type).to.be.instanceof(Basic.NumericType);
    expect((type as Basic.NumericType).getLength()).to.equal(4);
  });

  it("inline DATA from a date without offset and length stays a date", () => {
    const type = resolveVariable(`DATA date TYPE d.
  DATA(copy) = date.`, "copy")?.getType();
    expect(type).to.be.instanceof(Basic.DateType);
  });

  it("inline DATA from utclong_diff( ) is decfloat34", () => {
    const type = resolveVariable(`DATA high TYPE utclong.
  DATA low TYPE utclong.
  DATA(diff) = utclong_diff( high = high low = low ).`, "diff")?.getType();
    expect(type).to.be.instanceof(Basic.DecFloat34Type);
  });

  it("inline DATA, CONVERT INTO UTCLONG", () => {
    const type = resolveVariable(`DATA date TYPE d.
  DATA time TYPE t.
  CONVERT DATE date TIME time TIME ZONE 'UTC' INTO UTCLONG DATA(ts).`, "ts")?.getType();
    expect(type).to.be.instanceof(Basic.UTCLongType);
  });

  it("inline DATA, CONVERT UTCLONG with DAYLIGHT SAVING TIME", () => {
    const type = resolveVariable(`DATA ts TYPE utclong.
  CONVERT UTCLONG ts TIME ZONE 'CET' INTO DATE DATA(date) TIME DATA(time) DAYLIGHT SAVING TIME DATA(dst).`, "dst")?.getType();
    expect(type).to.be.instanceof(Basic.CharacterType);
    expect((type as Basic.CharacterType).getLength()).to.equal(1);
  });

  it("inline DATA, CONVERT UTCLONG with FRACTIONAL SECONDS", () => {
    const type = resolveVariable(`DATA ts TYPE utclong.
  CONVERT UTCLONG ts INTO DATE DATA(date) TIME DATA(time) FRACTIONAL SECONDS DATA(frac) DAYLIGHT SAVING TIME DATA(dst) TIME ZONE sy-zonlo.`, "frac")?.getType();
    expect(type).to.be.instanceof(Basic.DecFloat34Type);
  });

  it("table type, alias of the primary and the secondary keys", () => {
    const type = resolveVariable(`
TYPES: BEGIN OF ty_row,
         k TYPE c LENGTH 1,
         n TYPE i,
       END OF ty_row.
DATA t TYPE SORTED TABLE OF ty_row WITH UNIQUE KEY primary_key ALIAS pk COMPONENTS n
  WITH NON-UNIQUE SORTED KEY s ALIAS other COMPONENTS k
  WITH NON-UNIQUE SORTED KEY plain COMPONENTS k n.`, "t")?.getType() as Basic.TableType;
    expect(type).to.be.instanceof(Basic.TableType);
    expect(type.getOptions().primaryKey?.alias).to.equal("pk");
    expect(type.getOptions().secondary?.map(k => [k.name, k.alias])).to.deep.equal([["s", "other"], ["plain", undefined]]);
    expect(type.findSecondaryKey("OTHER")?.name).to.equal("s");
    expect(type.findSecondaryKey("pk")).to.equal(undefined);
  });

});
