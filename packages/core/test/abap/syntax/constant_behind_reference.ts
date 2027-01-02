import {expect} from "chai";
import {runProgram} from "./_syntax_utils";
import {Registry} from "../../../src/registry";
import {MemoryFile} from "../../../src/files/memory_file";
import {SyntaxLogic} from "../../../src/abap/5_syntax/syntax";
import {ABAPObject} from "../../../src/objects/_abap_object";
import {ISpaghettiScopeNode} from "../../../src/abap/5_syntax/_spaghetti_scope";

type Position = "interface" | "class" | "method" | "static" | "subclass" | "submethod" | "program" | "form";

const abap = (position: Position, code: string) => {
  const at = (p: Position) => p === position ? code : "";
  return `
CLASS lcl DEFINITION DEFERRED.
DATA early TYPE REF TO lcl.
CLASS other DEFINITION.
  PUBLIC SECTION.
    CONSTANTS k TYPE i VALUE 2.
ENDCLASS.
CLASS other IMPLEMENTATION.
ENDCLASS.
INTERFACE lif.
  CONSTANTS ik TYPE i VALUE 2.
  CLASS-DATA iso TYPE REF TO lif.
  DATA iv TYPE i.
  ${at("interface")}
ENDINTERFACE.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    INTERFACES lif.
    ALIASES ak FOR lif~ik.
    TYPES: BEGIN OF ENUM en, e0, e1, END OF ENUM en.
    CONSTANTS k TYPE i VALUE 2.
    CONSTANTS zero TYPE i VALUE 0.
    CONSTANTS n TYPE n LENGTH 3 VALUE '012'.
    CONSTANTS char TYPE c VALUE 'A'.
    CONSTANTS: BEGIN OF sc,
                 f TYPE i VALUE 3,
                 BEGIN OF sub,
                   g TYPE i VALUE 4,
                 END OF sub,
               END OF sc.
    CLASS-DATA so TYPE REF TO lcl.
    CLASS-DATA oth TYPE REF TO other.
    CLASS-DATA stat TYPE i.
    DATA ino TYPE REF TO lcl.
    DATA io TYPE REF TO lif.
    DATA inst TYPE i.
    DATA ro TYPE i READ-ONLY.
    METHODS run IMPORTING par TYPE REF TO lcl.
    CLASS-METHODS stm.
    ${at("class")}
  PROTECTED SECTION.
    CONSTANTS prot TYPE i VALUE 2.
  PRIVATE SECTION.
    CONSTANTS priv TYPE i VALUE 2.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD run.
    ${at("method")}
  ENDMETHOD.
  METHOD stm.
    ${at("static")}
  ENDMETHOD.
ENDCLASS.
CLASS lsub DEFINITION INHERITING FROM lcl.
  PUBLIC SECTION.
    METHODS sub.
    ${at("subclass")}
ENDCLASS.
CLASS lsub IMPLEMENTATION.
  METHOD sub.
    ${at("submethod")}
  ENDMETHOD.
ENDCLASS.
TYPES: tc1 TYPE c LENGTH 1, tc2 TYPE c LENGTH 2.
TYPES: tp0 TYPE p LENGTH 8 DECIMALS 0, tp2 TYPE p LENGTH 8 DECIMALS 2.
DATA gref TYPE REF TO lcl.
${at("program")}
FORM foo.
  DATA ref TYPE REF TO lcl.
  DATA subref TYPE REF TO lsub.
  DATA iref TYPE REF TO lif.
  DATA obj TYPE REF TO object.
  DATA void TYPE REF TO cl_void.
  DATA num TYPE i.
  DATA: BEGIN OF st,
          o TYPE REF TO lcl,
          BEGIN OF s,
            o TYPE REF TO lcl,
          END OF s,
          f TYPE i,
        END OF st.
  DATA dref LIKE REF TO st.
  FIELD-SYMBOLS <ref> TYPE REF TO lcl.
  FIELD-SYMBOLS <st> LIKE st.
  ${at("form")}
ENDFORM.`;
};

const run = (position: Position, code: string) => runProgram(abap(position, code)).map(i => i.getMessage());

describe("syntax.ts, a constant behind a reference in VALUE, LENGTH and DECIMALS", () => {

  const valid: {[position in Position]: string[]} = {
    form: [
      "DATA x TYPE i VALUE ref->k.",
      "DATA x TYPE c LENGTH ref->k.",
      "DATA x TYPE p LENGTH 8 DECIMALS ref->k.",
      "DATA x(ref->k) TYPE c.",
      "DATA x TYPE c LENGTH ref->k VALUE ref->char.",
      "DATA x VALUE ref->k LIKE num.",
      "DATA: BEGIN OF x, a TYPE c LENGTH ref->k, b(ref->k) TYPE c, c TYPE i VALUE ref->k, END OF x.",
      "CONSTANTS x TYPE i VALUE ref->sc-f.",
      "CONSTANTS x TYPE i VALUE ref->sc-sub-g.",
      "CONSTANTS x(ref->k) TYPE c VALUE 'a'.",
      "CONSTANTS x TYPE p LENGTH 8 DECIMALS ref->k VALUE 1.",
      "CONSTANTS: BEGIN OF x, a TYPE i VALUE ref->k, END OF x.",
      "STATICS x TYPE i VALUE ref->k.",
      "STATICS x(ref->k) TYPE c.",
      "TYPES ty TYPE c LENGTH ref->k.",
      "TYPES ty(ref->k) TYPE c.",
      "TYPES ty TYPE p LENGTH 8 DECIMALS ref->k.",
      "TYPES: BEGIN OF ty, a TYPE c LENGTH ref->k, b(ref->k) TYPE c, END OF ty.",
      "TYPES: BEGIN OF ENUM ty, a VALUE IS INITIAL, b VALUE ref->k, END OF ENUM ty.",
      "DATA x TYPE lcl=>en VALUE ref->e1.",
      "DATA x TYPE lcl=>en VALUE ref->so->e1.",
      "DATA x TYPE c LENGTH ref->n.",
      "DATA x TYPE c LENGTH ref->lif~ik.",
      "DATA x TYPE c LENGTH ref->ak.",
      "DATA x TYPE c LENGTH subref->k.",
      "DATA x TYPE c LENGTH iref->ik.",
      "DATA x TYPE c LENGTH ref->so->k.",
      "DATA x TYPE c LENGTH ref->ino->k.",
      "DATA x TYPE c LENGTH ref->io->ik.",
      "DATA x TYPE c LENGTH lcl=>so->k.",
      "DATA x TYPE i VALUE lcl=>so->so->sc-f.",
      "DATA x TYPE c LENGTH st-o->k.",
      "DATA x TYPE c LENGTH st-s-o->k.",
      "DATA x TYPE i VALUE <ref>->k.",
      "DATA x TYPE i VALUE <st>-o->k.",
      "DATA x TYPE i VALUE void->k.",
      "DATA x TYPE c LENGTH void->ref->k.",
    ],
    program: [
      "DATA x TYPE c LENGTH gref->k.",
      "CONSTANTS x TYPE i VALUE gref->k.",
      "PARAMETERS p TYPE c LENGTH gref->k.",
      "PARAMETERS p(gref->k) TYPE c.",
      "PARAMETERS p TYPE c LENGTH gref->so->k.",
      "PARAMETERS p TYPE c LENGTH lcl=>so->k.",
    ],
    method: [
      "DATA x TYPE c LENGTH me->k.",
      "DATA x(me->k) TYPE c.",
      "DATA x TYPE i VALUE me->sc-f.",
      "DATA x TYPE i VALUE me->priv.",
      "DATA x TYPE i VALUE me->lif~ik.",
      "DATA x TYPE i VALUE me->ak.",
      "DATA x TYPE i VALUE me->so->priv.",
      "DATA x TYPE i VALUE so->k.",
      "DATA x TYPE i VALUE ino->k.",
      "DATA x TYPE i VALUE par->k.",
    ],
    static: ["DATA x TYPE i VALUE so->k."],
    submethod: ["DATA x TYPE i VALUE me->k.", "DATA x TYPE i VALUE me->prot.", "DATA x TYPE i VALUE so->prot."],
    class: [
      "DATA x TYPE c LENGTH so->k.",
      "DATA x(so->k) TYPE c.",
      "DATA x TYPE p LENGTH 8 DECIMALS so->k.",
      "DATA x TYPE i VALUE so->k.",
      "CLASS-DATA x TYPE i VALUE so->k.",
      "CLASS-DATA: BEGIN OF x, a TYPE i VALUE so->k, b TYPE c LENGTH so->k, END OF x.",
      "CONSTANTS x TYPE i VALUE so->sc-f.",
      "CONSTANTS x TYPE i VALUE ino->k.",
      "TYPES ty TYPE c LENGTH so->k.",
      "DATA x TYPE i VALUE io->ik.",
      "DATA x TYPE i VALUE so->lif~ik.",
      "DATA x TYPE i VALUE so->ak.",
      "DATA x TYPE i VALUE so->so->k.",
      "DATA x TYPE i VALUE lcl=>so->k.",
      "DATA x TYPE i VALUE early->k.",
      "DATA x TYPE i VALUE oth->k.",
      "DATA x TYPE i VALUE lcl=>oth->k.",
    ],
    subclass: ["DATA x TYPE i VALUE so->k.", "DATA x TYPE i VALUE so->prot."],
    interface: ["CONSTANTS x TYPE i VALUE iso->ik.", "CONSTANTS x TYPE c LENGTH iso->ik VALUE 'a'."],
  };
  for (const position of Object.keys(valid) as Position[]) {
    for (const code of valid[position]) {
      it(`valid, ${position}: ${code}`, () => {
        expect(run(position, code)).to.deep.equal([]);
      });
    }
  }

  const notConstant = (name: string) => `VALUE, ${name} is not a constant`;
  const notFound = (name: string, def = "lcl") => `Attribute or constant "${name}" not found in "${def}"`;
  const invalid: [Position, string, string][] = [
    ["form", "DATA x TYPE i VALUE ref->inst.", notConstant("ref->inst")],
    ["form", "DATA x TYPE i VALUE ref->stat.", notConstant("ref->stat")],
    ["form", "DATA x TYPE i VALUE ref->ro.", notConstant("ref->ro")],
    ["form", "DATA x TYPE i VALUE ref->so.", notConstant("ref->so")],
    ["form", "DATA x TYPE i VALUE ref->lif~iv.", notConstant("ref->lif~iv")],
    ["form", "DATA x TYPE c LENGTH ref->stat.", notConstant("ref->stat")],
    ["form", "DATA x TYPE p LENGTH 8 DECIMALS ref->stat.", notConstant("ref->stat")],
    ["form", "DATA x(ref->stat) TYPE c.", notConstant("ref->stat")],
    ["form", "STATICS x TYPE i VALUE ref->stat.", notConstant("ref->stat")],
    ["form", "TYPES ty TYPE c LENGTH ref->inst.", notConstant("ref->inst")],
    ["form", "DATA x TYPE i VALUE <st>-f.", notConstant("<st>-f")],
    ["form", "DATA x TYPE c LENGTH <ref>.", notConstant("<ref>")],
    ["form", "DATA x TYPE i VALUE ref->nope.", notFound("nope")],
    ["form", "DATA x TYPE c LENGTH ref->nope.", notFound("nope")],
    ["form", "DATA x TYPE i VALUE ref->run.", notFound("run")],
    ["form", "DATA x TYPE i VALUE ref->nope->k.", notFound("nope")],
    ["form", "DATA x TYPE i VALUE ref->lif~nope.", notFound("lif~nope")],
    ["form", "DATA x TYPE i VALUE nope->k.", `"nope" not found, findTop`],
    ["form", "DATA x TYPE i VALUE <nope>->k.", `"<nope>" not found, SourceFieldSymbol`],
    ["form", "DATA x TYPE c LENGTH ref->priv.", `Attribute "priv" is private and cannot be accessed`],
    ["form", "DATA x TYPE i VALUE ref->prot.", `Attribute "prot" is protected and cannot be accessed`],
    // only the reference to an object is possible, a data reference is not
    ["form", "DATA x TYPE i VALUE dref->f.", notConstant("dref->f")],
    ["form", "DATA x TYPE i VALUE dref->o->k.", notConstant("dref->o->k")],
    ["form", "DATA x TYPE i VALUE num->k.", notConstant("num->k")],
    ["form", "DATA x TYPE i VALUE st-f->k.", notConstant("st-f->k")],
    ["form", "DATA x TYPE i VALUE ref->inst->k.", notConstant("ref->inst->k")],
    ["form", "DATA x TYPE i VALUE obj->k.", notConstant("obj->k")],
    // the value and the type are those of the constant
    ["form", "DATA x TYPE c LENGTH ref->zero.", `The length of type "C" must be from 1 to 262143`],
    ["form", "DATA x TYPE c LENGTH ref->char.", "LENGTH, ref->char is not a numeric constant"],
    ["form", "DATA x TYPE c LENGTH ref->sc.", "LENGTH, ref->sc is not a numeric constant"],
    ["form", "DATA x TYPE p LENGTH 8 DECIMALS ref->char.", "DECIMALS, ref->char is not an unsigned numeric constant"],
    ["form", "DATA x TYPE i VALUE ref->e1.",
      "VALUE, the enumerated constant ref->e1 is only compatible with its own type and character-like types"],
    ["program", "PARAMETERS p TYPE c LENGTH gref->stat.", notConstant("gref->stat")],
    ["method", "DATA x TYPE i VALUE me->inst.", notConstant("me->inst")],
    ["static", "DATA x TYPE i VALUE me->k.", `"me" cannot be used in static methods`],
    ["submethod", "DATA x TYPE i VALUE me->priv.", `Attribute "priv" is private and cannot be accessed`],
    ["class", "DATA x TYPE i VALUE me->k.", `"me" not found, findTop`],
    ["class", "DATA x TYPE i VALUE me->so->k.", `"me" not found, findTop`],
    ["class", "DATA x TYPE i VALUE so->stat.", notConstant("so->stat")],
    ["class", "DATA x TYPE i VALUE so->inst.", notConstant("so->inst")],
    ["class", "DATA x TYPE i VALUE so->priv.", notFound("priv")],
    ["class", "DATA x TYPE i VALUE so->late. CONSTANTS late TYPE i VALUE 1.", notFound("late")],
    ["subclass", "DATA x TYPE i VALUE me->k.", `"me" not found, findTop`],
    ["interface", "CONSTANTS x TYPE i VALUE iso->iv.", notConstant("iso->iv")],
  ];
  for (const [position, code, message] of invalid) {
    it(`not valid, ${position}: ${code}`, () => {
      expect(run(position, code)).to.deep.equal([message]);
    });
  }

  const sameType: [string, string, string][] = [
    ["TYPE c LENGTH ref->k", "tc2", "tc1"],
    ["TYPE c LENGTH ref->so->k", "tc2", "tc1"],
    ["TYPE p LENGTH 8 DECIMALS iref->ik", "tp2", "tp0"],
  ];
  for (const [type, same, different] of sameType) {
    it(`the length and decimals are the value of the constant, ${type}`, () => {
      // a reference only takes a field with the same length and decimals
      const code = (name: string) => `DATA x ${type}.\nDATA r TYPE REF TO ${name}.\nGET REFERENCE OF x INTO r.`;
      expect(run("form", code(same))).to.deep.equal([]);
      expect(run("form", code(different)).length).to.equal(1);
    });
  }

  it("references of the variable and the constant", () => {
    const code = abap("form", "DATA x TYPE i VALUE ref->so->sc-f.");
    const reg = new Registry().addFile(new MemoryFile("zfoobar.prog.abap", code)).parse();
    const row = code.split("\n").findIndex(l => l.includes("DATA x")) + 1;
    const found: string[] = [];
    const collect = (node: ISpaghettiScopeNode) => {
      for (const r of node.getData().references.filter(r => r.position.getStart().getRow() === row)) {
        found.push(`${r.referenceType} ${r.position.getName()} -> ${r.resolved?.getName()}`);
      }
      node.getChildren().forEach(collect);
    };
    collect(new SyntaxLogic(reg, reg.getFirstObject()! as ABAPObject).run().spaghetti.getTop());
    expect(found).to.deep.equal(["Read From ref -> ref", "Read From so -> so", "Read From sc -> sc"]);
  });
});
