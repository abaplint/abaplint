import {expect} from "chai";
import {EnumType} from "../../../src/abap/types/basic/enum_type";
import * as Basic from "../../../src/abap/types/basic";
import {Registry} from "../../../src/registry";
import {SyntaxLogic} from "../../../src/abap/5_syntax/syntax";
import {ABAPObject} from "../../../src/objects/_abap_object";
import {Position} from "../../../src/position";
import {MemoryFile} from "../../../src/files/memory_file";
import {runProgram} from "./_syntax_utils";

function findEnum(abap: string, name: string): EnumType {
  const filename = "zfoobar.prog.abap";
  const reg = new Registry().addFile(new MemoryFile(filename, "REPORT zfoobar.\n" + abap)).parse();
  const scope = new SyntaxLogic(reg, reg.getFirstObject()! as ABAPObject).run().spaghetti.lookupPosition(new Position(1, 1), filename);
  const type = scope?.findType(name)?.getType();
  expect(type).to.be.instanceof(EnumType);
  return type as EnumType;
}

function constants(type: EnumType) {
  return type.getConstants().map(c => ({name: c.identifier.getName(), value: c.value}));
}

describe("syntax.ts, base type and constants of an enumerated type", () => {

  it("i without BASE TYPE, constants without VALUE", () => {
    const type = findEnum("TYPES: BEGIN OF ENUM en, e1, e2, END OF ENUM en.", "en");
    expect(type.getBaseType()).to.be.instanceof(Basic.IntegerType);
    expect(constants(type)).to.deep.equal([{name: "e1", value: undefined}, {name: "e2", value: undefined}]);
  });

  it("local base type, VALUE, enumerated structure", () => {
    const type = findEnum(`TYPES c4 TYPE c LENGTH 4.
CONSTANTS lc TYPE c4 VALUE 'x y'.
TYPES: BEGIN OF ENUM cn STRUCTURE cs BASE TYPE c4, c1 VALUE 'zz', c2 VALUE IS INITIAL, c3 VALUE lc, END OF ENUM cn STRUCTURE cs.`, "cn");
    const base = type.getBaseType();
    expect(base).to.be.instanceof(Basic.CharacterType);
    expect((base as Basic.CharacterType).getLength()).to.equal(4);
    expect(constants(type)).to.deep.equal([
      {name: "c1", value: "'zz'"}, {name: "c2", value: "IS INITIAL"}, {name: "c3", value: "lc"}]);
  });

  it("the constant behind VALUE gets a reference", () => {
    const filename = "zfoobar.prog.abap";
    const reg = new Registry().addFile(new MemoryFile(filename, `REPORT zfoobar.
CONSTANTS lc TYPE i VALUE 7.
TYPES: BEGIN OF ENUM en, e1 VALUE IS INITIAL, e2 VALUE lc, END OF ENUM en.`)).parse();
    const scope = new SyntaxLogic(reg, reg.getFirstObject()! as ABAPObject).run().spaghetti.lookupPosition(new Position(1, 1), filename);
    const names = scope?.getData().references.filter(r => r.position.getStart().getRow() === 3).map(r => r.resolved?.getName());
    expect(names).to.include("lc");
  });

  it("unknown constant behind VALUE, error", () => {
    expect(runProgram(`REPORT zfoobar.
TYPES: BEGIN OF ENUM en, e1 VALUE IS INITIAL, e2 VALUE nope, END OF ENUM en.`).length).to.equal(1);
  });

  it("negative number", () => {
    const type = findEnum("TYPES: BEGIN OF ENUM en, e1 VALUE IS INITIAL, e2 VALUE -10, END OF ENUM en.", "en");
    expect(type.getConstants()[1].value).to.equal("-10");
  });

  for (const {name, type} of [
    {name: "int8", type: Basic.Integer8Type},
    {name: "decfloat34", type: Basic.DecFloat34Type},
    {name: "utclong", type: Basic.UTCLongType},
    {name: "x", type: Basic.HexType},
    {name: "d", type: Basic.DateType}]) {
    it("built-in base type " + name, () => {
      const found = findEnum(`TYPES: BEGIN OF ENUM en BASE TYPE ${name}, e1 VALUE IS INITIAL, END OF ENUM en.`, "en");
      expect(found.getBaseType()).to.be.instanceof(type);
    });
  }

  const declarations = `INTERFACE lif.
  TYPES ty TYPE x LENGTH 3.
ENDINTERFACE.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    INTERFACES lif.
    ALIASES al FOR lif~ty.
    TYPES tc TYPE c LENGTH 3.
    TYPES: BEGIN OF st, f TYPE c LENGTH 4, BEGIN OF n, g TYPE i, END OF n, END OF st.
  PRIVATE SECTION.
    TYPES priv TYPE i.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
ENDCLASS.
TYPES: BEGIN OF ty_row, f TYPE c LENGTH 4, BEGIN OF n, g TYPE i, END OF n, END OF ty_row.
DATA oref TYPE REF TO lcl.
`;

  for (const {base, abap} of [
    {base: "lcl=>tc", abap: "c LENGTH 3"},
    {base: "lcl=>st-f", abap: "c LENGTH 4"},
    {base: "lcl=>st-n-g", abap: "i"},
    {base: "lcl=>al", abap: "x LENGTH 3"},
    {base: "lcl=>lif~ty", abap: "x LENGTH 3"},
    {base: "lif=>ty", abap: "x LENGTH 3"},
    {base: "oref->tc", abap: "c LENGTH 3"},
    {base: "ty_row-f", abap: "c LENGTH 4"},
    {base: "ty_row-n-g", abap: "i"},
    {base: "sy-index", abap: "i"}]) {
    it("base type " + base, () => {
      const code = declarations + `TYPES: BEGIN OF ENUM en BASE TYPE ${base}, e1 VALUE IS INITIAL, END OF ENUM en.`;
      expect(findEnum(code, "en").getBaseType()?.toABAP()).to.equal(abap);
      expect(runProgram("REPORT zfoobar.\n" + code).length).to.equal(0);
    });
  }

  it("in a class, base type of the class itself and of its interface", () => {
    const issues = runProgram(`REPORT zfoobar.
INTERFACE lif.
  TYPES ty TYPE c LENGTH 3.
ENDINTERFACE.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    INTERFACES lif.
    TYPES tc TYPE i.
    TYPES: BEGIN OF ENUM an BASE TYPE lcl=>tc, a1, END OF ENUM an.
    TYPES: BEGIN OF ENUM bn BASE TYPE lif~ty, b1 VALUE IS INITIAL, END OF ENUM bn.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
ENDCLASS.`);
    expect(issues.length).to.equal(0);
  });

  it("private type of a class, error", () => {
    const issues = runProgram("REPORT zfoobar.\n" + declarations + "TYPES: BEGIN OF ENUM en BASE TYPE lcl=>priv, e1, END OF ENUM en.");
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.contain("private");
  });

  it("base type of a class and component not found", () => {
    for (const base of ["lcl=>nope", "ty_row-nope"]) {
      const type = findEnum(declarations + `TYPES: BEGIN OF ENUM en BASE TYPE ${base}, e1 VALUE IS INITIAL, END OF ENUM en.`, "en");
      expect(type.getBaseType()).to.equal(undefined);
    }
  });

  it("unknown base type", () => {
    const type = findEnum("TYPES: BEGIN OF ENUM en BASE TYPE zunknown, e1 VALUE IS INITIAL, END OF ENUM en.", "en");
    expect(type.getConstants().length).to.equal(1);
  });

  it("CONV with the base type utclong", () => {
    expect(runProgram(`REPORT zfoobar.
TYPES: BEGIN OF ENUM un BASE TYPE utclong, u1 VALUE IS INITIAL, END OF ENUM un.
DATA u TYPE utclong.
DATA e TYPE un.
u = CONV utclong( u1 ).
e = CONV un( u ).`).length).to.equal(0);
  });

  it("CONV utclong of another base type, error", () => {
    expect(runProgram(`REPORT zfoobar.
TYPES: BEGIN OF ENUM en, e1, END OF ENUM en.
DATA u TYPE utclong.
u = CONV utclong( e1 ).`).length).to.equal(1);
  });
});
