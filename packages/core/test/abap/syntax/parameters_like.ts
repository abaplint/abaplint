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
      `PARAMETERS p DEFAULT gi LIKE (gc).`,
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

});
