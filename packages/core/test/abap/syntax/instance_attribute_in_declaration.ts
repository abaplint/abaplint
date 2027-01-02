import {expect} from "chai";
import {runProgram} from "./_syntax_utils";
import {Registry} from "../../../src/registry";
import {MemoryFile} from "../../../src/files/memory_file";
import {ABAPObject} from "../../../src/objects/_abap_object";
import {UnknownTypes} from "../../../src/rules";

type Position = "definition" | "static" | "instance" | "subclass";

const run = (position: Position, code: string) => {
  const at = (p: Position) => p === position ? code : "";
  const abap = `
CLASS other DEFINITION.
  PUBLIC SECTION.
    CONSTANTS ko TYPE i VALUE 3.
    DATA oth TYPE i.
ENDCLASS.
CLASS other IMPLEMENTATION.
ENDCLASS.
DATA hidden TYPE REF TO other.
DATA: BEGIN OF both,
        outer TYPE i,
      END OF both.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CONSTANTS k TYPE i VALUE 2.
    CONSTANTS: BEGIN OF sc,
                 f TYPE i VALUE 3,
               END OF sc.
    TYPES: BEGIN OF ty,
             f TYPE i,
             o TYPE REF TO lcl,
             d TYPE REF TO i,
           END OF ty.
    CLASS-DATA so TYPE REF TO lcl.
    DATA ref TYPE REF TO lcl.
    DATA attr TYPE i.
    DATA text TYPE c LENGTH 5.
    DATA st TYPE ty.
    DATA tab TYPE STANDARD TABLE OF ty WITH DEFAULT KEY.
    DATA dref TYPE REF TO ty.
    DATA hidden TYPE REF TO lcl.
    DATA: BEGIN OF both,
            inner TYPE i,
          END OF both.
    CLASS-METHODS run.
    METHODS inst.
    ${at("definition")}
  PRIVATE SECTION.
    DATA priv TYPE REF TO lcl.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD run.
    ${at("static")}
  ENDMETHOD.
  METHOD inst.
    ${at("instance")}
  ENDMETHOD.
ENDCLASS.
CLASS lsub DEFINITION INHERITING FROM lcl.
  PUBLIC SECTION.
    CLASS-METHODS sub.
ENDCLASS.
CLASS lsub IMPLEMENTATION.
  METHOD sub.
    ${at("subclass")}
  ENDMETHOD.
ENDCLASS.`;
  // check_syntax does not report a type that is not found, unknown_types does
  const reg = new Registry().addFile(new MemoryFile("zfoobar.prog.abap", abap)).parse();
  const unknown = new UnknownTypes().initialize(reg).run(reg.getFirstObject()! as ABAPObject);
  return [...runProgram(abap), ...unknown].map(i => i.getMessage());
};

const notFound = (name: string) => `"${name}" not found, findTop`;
const noAttribute = (name: string, cls: string) => `Attribute or constant "${name}" not found in "${cls}"`;

describe("syntax.ts, an instance attribute in a declaration of a static method", () => {

  const valid: string[] = [
    "DATA x LIKE ref.",
    "DATA x LIKE ref->attr.",
    "DATA x LIKE ref->st-f.",
    "DATA x LIKE ref->ref->attr.",
    "DATA x LIKE ref->priv.",
    "DATA x LIKE priv->attr.",
    "DATA x LIKE dref->f.",
    "DATA x LIKE dref->*.",
    "DATA x LIKE dref->*-f.",
    "DATA x LIKE st-o->attr.",
    "DATA x LIKE st-d->*.",
    "DATA x LIKE LINE OF ref->tab.",
    "DATA x LIKE TABLE OF ref->attr.",
    "DATA x LIKE RANGE OF ref->attr.",
    "DATA x LIKE REF TO ref->attr.",
    "DATA: BEGIN OF x, y LIKE ref->attr, z TYPE c LENGTH ref->k, END OF x.",
    "STATICS x LIKE ref->attr.",
    "CONSTANTS x LIKE ref->attr VALUE 1.",
    "TYPES ty_x LIKE ref->attr.",
    "TYPES ty_x TYPE c LENGTH ref->k.",
    "FIELD-SYMBOLS <x> LIKE ref->attr.",
    "FIELD-SYMBOLS <x> LIKE LINE OF ref->tab.",
    "DATA x TYPE c LENGTH ref->k.",
    "DATA x(ref->k) TYPE c.",
    "DATA x TYPE p LENGTH 8 DECIMALS ref->k.",
    "DATA x TYPE i VALUE ref->k.",
    "DATA x TYPE i VALUE ref->sc-f.",
    "DATA x TYPE i VALUE ref->ref->k.",
    "DATA x TYPE c LENGTH st-o->k.",
    "STATICS x TYPE i VALUE ref->k.",
    "CONSTANTS x TYPE i VALUE ref->k.",
    "DATA BEGIN OF x.\nINCLUDE STRUCTURE st.\nDATA END OF x.\nx-f = 1.",
    "DATA BEGIN OF x.\nINCLUDE STRUCTURE ref->st.\nDATA END OF x.\nx-f = 1.",
    // the type is the one of the attribute
    "DATA x LIKE ref->st.\nx-f = 1.",
    "DATA x LIKE ref->text.\nDATA r TYPE REF TO lcl.\nr = NEW #( ).\nGET REFERENCE OF r->text INTO DATA(d).\nGET REFERENCE OF x INTO d.",
    // a variable of the program with the same name is hidden
    "DATA x LIKE hidden->attr.",
    "DATA x LIKE hidden.\nx->attr = 1.",
    "DATA x TYPE i VALUE hidden->k.",
    // but a local variable is not
    "DATA ref TYPE REF TO other.\nDATA x LIKE ref->oth.",
    // the structure that has the component
    "DATA x LIKE both-inner.",
    "DATA x LIKE both-outer.",
  ];
  for (const code of valid) {
    it(`valid: ${code}`, () => {
      expect(run("static", code)).to.deep.equal([]);
    });
  }

  const invalid: [string, string][] = [
    // an operand of a statement needs the instance
    ["DATA x TYPE i.\nx = ref->k.", notFound("ref")],
    ["DATA x TYPE i.\nx = ref->attr.", notFound("ref")],
    ["DATA x TYPE i.\nx = ref->so->k.", notFound("ref")],
    ["DATA x TYPE i.\nx = attr.", notFound("attr")],
    ["DATA x TYPE i.\nx = st-o->k.", notFound("st")],
    ["DATA d TYPE REF TO data.\nCREATE DATA d LIKE ref->attr.", notFound("ref")],
    ["DATA d TYPE REF TO data.\nCREATE DATA d LIKE attr.", notFound("attr")],
    ["FIELD-SYMBOLS <x> TYPE any.\nDATA c TYPE i.\nASSIGN c TO <x> CASTING LIKE ref->attr.", notFound("ref")],
    ["DATA x LIKE me->attr.", `"me" cannot be used in static methods`],
    ["DATA x TYPE i VALUE me->k.", `"me" cannot be used in static methods`],
    // only constants have a value
    ["DATA x TYPE i VALUE ref->attr.", "VALUE, ref->attr is not a constant"],
    ["DATA x TYPE c LENGTH ref->attr.", "VALUE, ref->attr is not a constant"],
    ["DATA x TYPE i VALUE dref->f.", "VALUE, dref->f is not a constant"],
    ["DATA x TYPE i VALUE attr.", notFound("attr")],
    ["DATA x LIKE ref->nope.", noAttribute("nope", "lcl")],
    ["DATA x TYPE i VALUE ref->nope.", noAttribute("nope", "lcl")],
    ["DATA x LIKE both-nope.", `Variable "X" contains unknown: Type error, field not part of structure both-nope`],
    ["DATA x LIKE nope->attr.", notFound("nope")],
    ["DATA x TYPE i VALUE nope->k.", notFound("nope")],
    ["DATA x LIKE attr->k.", "Not an object reference, field chain"],
    ["DATA x LIKE hidden->oth.", noAttribute("oth", "lcl")],
    ["DATA x TYPE i VALUE hidden->ko.", noAttribute("ko", "lcl")],
    ["DATA ref TYPE REF TO other.\nDATA x LIKE ref->attr.", noAttribute("attr", "other")],
  ];
  for (const [code, message] of invalid) {
    it(`not valid: ${code}`, () => {
      expect(run("static", code)).to.deep.equal([message]);
    });
  }

  const others: [Position, string, string[]][] = [
    ["instance", "DATA x LIKE ref->attr.", []],
    ["instance", "DATA x LIKE hidden->attr.", []],
    ["instance", "DATA ref TYPE REF TO other.\nDATA x LIKE ref->oth.", []],
    ["instance", "DATA x TYPE c LENGTH ref->k.\nDATA y TYPE i.\ny = ref->k.", []],
    ["definition", "CLASS-DATA y LIKE ref->attr.", []],
    ["definition", "CLASS-DATA y TYPE i VALUE ref->k.", []],
    ["subclass", "DATA x LIKE ref->attr.", []],
    ["subclass", "DATA x TYPE i VALUE ref->k.", []],
    ["subclass", "DATA x LIKE priv->attr.", [notFound("priv")]],
  ];
  for (const [position, code, messages] of others) {
    it(`${position}: ${code}`, () => {
      expect(run(position, code)).to.deep.equal(messages);
    });
  }
});
