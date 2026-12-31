import {expect} from "chai";
import {Config} from "../../../src/config";
import {Registry} from "../../../src/registry";
import {MemoryFile} from "../../../src/files/memory_file";
import {SyntaxLogic} from "../../../src/abap/5_syntax/syntax";
import {ABAPObject} from "../../../src/objects/_abap_object";
import {ReferenceType} from "../../../src/abap/5_syntax/_reference";
import {ISpaghettiScopeNode} from "../../../src/abap/5_syntax/_spaghetti_scope";

const KEYS = new Set(["parser_error", "structure", "check_syntax", "unknown_types"]);

const DEFINITIONS = `REPORT zfoobar.
TYPES: BEGIN OF ty,
         x TYPE i,
         c TYPE c LENGTH 10,
       END OF ty.
INTERFACE lif.
  CONSTANTS ci TYPE i VALUE 1.
  DATA ia TYPE i.
ENDINTERFACE.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    INTERFACES lif.
    ALIASES al FOR lif~ia.
    CONSTANTS co TYPE i VALUE 1.
    CONSTANTS cc TYPE c LENGTH 10 VALUE 'A'.
    CLASS-DATA stat TYPE ty.
    CLASS-DATA sref TYPE REF TO lcl.
    DATA attr TYPE ty.
    DATA next TYPE REF TO lcl.
  PRIVATE SECTION.
    DATA priv TYPE i.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
ENDCLASS.
DATA: BEGIN OF gs,
        dref TYPE REF TO ty,
        oref TYPE REF TO lcl,
      END OF gs.
DATA dref TYPE REF TO ty.
DATA oref TYPE REF TO lcl.
DATA iref TYPE REF TO i.
DATA gi TYPE i.
DATA gc TYPE c LENGTH 10.
FIELD-SYMBOLS <fs> TYPE ty.
FIELD-SYMBOLS <fi> TYPE i.
FIELD-SYMBOLS <gs> LIKE gs.
`;

function parse(code: string) {
  return new Registry(Config.getDefault()).addFile(new MemoryFile("zfoobar.prog.abap", DEFINITIONS + code)).parse();
}

function issues(code: string): string[] {
  return parse(code).findIssues().filter(i => KEYS.has(i.getKey())).map(i => i.getMessage());
}

function programScope(code: string): ISpaghettiScopeNode {
  const reg = parse(code);
  const obj = reg.getFirstObject() as ABAPObject;
  return new SyntaxLogic(reg, obj).run().spaghetti.getFirstChild()!.getFirstChild()!;
}

function typeOf(code: string): string | undefined {
  return programScope(code).getData().vars["P"]?.getType().toABAP();
}

describe("syntax, PARAMETERS LIKE", () => {

  const valid: {operand: string, type: string}[] = [
    {operand: "gi", type: "i"},
    {operand: "dref->x", type: "i"},
    {operand: "dref->*-x", type: "i"},
    {operand: "iref->*", type: "i"},
    {operand: "oref->attr-x", type: "i"},
    {operand: "oref->next->attr-x", type: "i"},
    {operand: "oref->lif~ia", type: "i"},
    {operand: "oref->al", type: "i"},
    {operand: "lcl=>co", type: "i"},
    {operand: "lcl=>stat-x", type: "i"},
    {operand: "lcl=>attr-x", type: "i"},
    {operand: "lcl=>sref->attr-x", type: "i"},
    {operand: "lcl=>lif~ci", type: "i"},
    {operand: "lif=>ci", type: "i"},
    {operand: "<fi>", type: "i"},
    {operand: "<fs>-x", type: "i"},
    {operand: "gs-dref->x", type: "i"},
    {operand: "gs-oref->attr-x", type: "i"},
    {operand: "<gs>-dref->*-x", type: "i"},
    {operand: "gc+2(3)", type: "c LENGTH 3"},
    {operand: "dref->c(3)", type: "c LENGTH 3"},
    {operand: "lcl=>cc+2(3)", type: "c LENGTH 3"},
    {operand: "<fs>-c+2(3)", type: "c LENGTH 3"},
  ];

  for (const {operand, type} of valid) {
    it(`LIKE ${operand}`, () => {
      const code = `PARAMETERS p LIKE ${operand}.`;
      expect(issues(code)).to.deep.equal([]);
      expect(typeOf(code)).to.equal(type);
    });
  }

  it("the operand is the one behind LIKE, not the one behind DEFAULT", () => {
    for (const code of [
      `PARAMETERS p DEFAULT gi LIKE dref->c.`,
      `PARAMETERS p LIKE dref->c DEFAULT gi.`,
    ]) {
      expect(issues(code), code).to.deep.equal([]);
      expect(typeOf(code), code).to.equal("c LENGTH 10");
    }
  });

  it("there is a reference to the variable and to the attribute", () => {
    const names = programScope(`PARAMETERS p LIKE oref->attr-x.`).getData().references
      .filter(r => r.referenceType === ReferenceType.TypeReference)
      .map(r => r.resolved?.getName().toUpperCase());
    expect(names).to.include("OREF");
    expect(names).to.include("ATTR");
  });

  const invalid: {operand: string, message: string}[] = [
    {operand: "oref->priv", message: `Attribute "priv" is private and cannot be accessed`},
    {operand: "oref->nope", message: `Attribute or constant "nope" not found in "lcl"`},
    {operand: "lcl=>nope", message: `Attribute or constant "nope" not found in "lcl"`},
    {operand: "dref->nope", message: `Component "nope" not found in data reference structure`},
    {operand: "oref->*", message: `Not a data reference, cannot be dereferenced`},
    {operand: "gi->x", message: `Not an object reference, field chain`},
    {operand: "gc+9(3)", message: `Length 3 exceeds the remaining length 1 of the field`},
  ];

  for (const {operand, message} of invalid) {
    it(`LIKE ${operand}, reported`, () => {
      expect(issues(`PARAMETERS p LIKE ${operand}.`)).to.deep.equal([message]);
    });
  }

  describe("a name in parentheses", () => {
    const NAMES = `
TYPES: BEGIN OF flat,
         c TYPE c LENGTH 3,
         BEGIN OF sub,
           n TYPE n LENGTH 2,
           d TYPE d,
         END OF sub,
       END OF flat.
TYPES: BEGIN OF deep,
         c TYPE c LENGTH 3,
         s TYPE string,
       END OF deep.
DATA gn TYPE n LENGTH 5.
DATA gd TYPE d.
DATA gt TYPE t.
DATA gx TYPE x LENGTH 5.
DATA gstr TYPE string.
DATA gflat TYPE flat.
DATA gdeep TYPE deep.
DATA cref TYPE REF TO flat.
DATA header TYPE STANDARD TABLE OF flat WITH HEADER LINE.
DATA iheader TYPE STANDARD TABLE OF i WITH HEADER LINE.
DATA sheader TYPE STANDARD TABLE OF string WITH HEADER LINE.
DATA tab TYPE STANDARD TABLE OF flat.
FIELD-SYMBOLS <c> TYPE c.
FIELD-SYMBOLS <n> TYPE n.
FIELD-SYMBOLS <x> TYPE x.
FIELD-SYMBOLS <p> TYPE p.
FIELD-SYMBOLS <any> TYPE any.
FIELD-SYMBOLS <data> TYPE data.
FIELD-SYMBOLS <simple> TYPE simple.
FIELD-SYMBOLS <clike> TYPE clike.
FIELD-SYMBOLS <csequence> TYPE csequence.
FIELD-SYMBOLS <numeric> TYPE numeric.
FIELD-SYMBOLS <xsequence> TYPE xsequence.
`;

    for (const name of ["gc", "gn", "gd", "gt", "gflat", "header", "dref->c", "<fs>-c", "cref->*", "lcl=>cc", "sy-repid", "space",
      "text-001", "<c>", "<n>", "<any>", "<data>", "<simple>", "<clike>", "<csequence>",
      "'T000-MANDT'", "'t000-mandt'", "'NOPE'", "''"]) {
      it(`LIKE (${name}), the type is not the one of the name`, () => {
        const code = NAMES + `PARAMETERS p LIKE (${name}).`;
        expect(issues(code)).to.deep.equal([]);
        expect(typeOf(code)).to.equal("c LENGTH 132");
      });
    }

    for (const name of ["gi", "gx", "gstr", "gdeep", "iheader", "sheader", "tab", "dref", "oref", "dref->x", "<fi>", "<x>", "<p>",
      "<numeric>", "<xsequence>", "sy-tabix", "sy", "5", "-1", "`T000-MANDT`"]) {
      it(`LIKE (${name}), not flat and character-like`, () => {
        const code = NAMES + `PARAMETERS p LIKE (${name}).`;
        expect(issues(code)).to.deep.equal([
          `"${name}" cannot hold a name, a flat character-like field or literal is expected in parentheses`]);
      });
    }

    for (const name of ["gc+2(3)", "gc(3)", "'T000' & '-MANDT'"]) {
      it(`LIKE (${name}), not a name or literal`, () => {
        expect(issues(NAMES + `PARAMETERS p LIKE (${name}).`)).to.deep.equal([
          `"${name}" is not possible in parentheses, only a name or a literal`]);
      });
    }

    for (const name of ["nope", "p", "gs-nope", "dref->nope", "lcl=>nope", "oref->priv"]) {
      it(`LIKE (${name}), unknown or not accessible`, () => {
        expect(issues(`PARAMETERS p LIKE (${name}).`).length).to.equal(1);
      });
    }

    it("a text symbol, also with a structure of the same name", () => {
      const text = "DATA: BEGIN OF text, a TYPE c LENGTH 3, i TYPE i, END OF text.\n";
      for (const name of ["text-001", "TEXT-abc", "text", "text-a"]) {
        const expected = name === "text" ? 1 : 0;
        expect(issues(text + `PARAMETERS p LIKE (${name}).`).length, name).to.equal(expected);
      }
      expect(issues(text + `PARAMETERS p LIKE (text-i).`).length).to.equal(1);
      expect(issues(`PARAMETERS p LIKE (text-a).`).length).to.equal(1);
    });

    it("other additions", () => {
      for (const code of [
        `PARAMETERS p DEFAULT gi LIKE (gc).`,
        `PARAMETERS p LIKE (gc) DEFAULT gi.`,
        `PARAMETERS p DEFAULT gi LIKE ('T000-MANDT').`,
        `PARAMETERS p LIKE (gc) LENGTH 5.`,
        `PARAMETERS p LIKE (gc) OBLIGATORY LOWER CASE MODIF ID abc.`,
        `PARAMETERS: p LIKE (gc), q LIKE ('T000-MANDT').`,
      ]) {
        expect(issues(code), code).to.deep.equal([]);
        expect(typeOf(code), code).to.equal("c LENGTH 132");
      }
    });

    it("the parameter is a field of length 132", () => {
      expect(issues(`PARAMETERS p LIKE (gc).\nWRITE p+131(1).\ngi = p.\nDATA d LIKE p.`)).to.deep.equal([]);
      expect(issues(`PARAMETERS p LIKE (gc).\nWRITE p+132(1).`).length).to.equal(1);
      expect(issues(`PARAMETERS p LIKE (gc).\nWRITE p-x.`).length).to.equal(1);
    });

    it("the name is read", () => {
      const names = programScope(`PARAMETERS p LIKE (gc).`).getData().references
        .filter(r => r.referenceType === ReferenceType.DataReadReference)
        .map(r => r.resolved?.getName().toUpperCase());
      expect(names).to.include("GC");
    });
  });

});
