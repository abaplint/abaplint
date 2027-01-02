import {expect} from "chai";
import {runProgram} from "./_syntax_utils";
import {Registry} from "../../../src/registry";
import {MemoryFile} from "../../../src/files/memory_file";
import {Unknown} from "../../../src/abap/2_statements/statements/_statement";

const header = `
INTERFACE lif.
  DATA iv TYPE i.
  CONSTANTS ico TYPE i VALUE 5.
ENDINTERFACE.
CLASS sup DEFINITION.
  PUBLIC SECTION.
    DATA sv TYPE i.
  PROTECTED SECTION.
    DATA spr TYPE i.
ENDCLASS.
CLASS lcl DEFINITION INHERITING FROM sup.
  PUBLIC SECTION.
    INTERFACES lif.
    ALIASES ali FOR lif~iv.
    TYPES: BEGIN OF ty_struc,
             f TYPE i,
             c TYPE c LENGTH 4,
             o TYPE REF TO lcl,
           END OF ty_struc.
    TYPES: BEGIN OF ty_row,
             n TYPE i,
             k TYPE c LENGTH 4,
             o TYPE REF TO lcl,
             j TYPE REF TO lif,
             dr TYPE REF TO i,
             ds TYPE REF TO ty_struc,
             g TYPE REF TO data,
             BEGIN OF s,
               a TYPE c LENGTH 4,
               o TYPE REF TO lcl,
             END OF s,
           END OF ty_row.
    TYPES ty_rows TYPE STANDARD TABLE OF ty_row WITH EMPTY KEY.
    DATA v TYPE i.
    DATA c TYPE c LENGTH 4.
    DATA struc TYPE ty_struc.
    DATA o2 TYPE REF TO lcl.
    DATA dr TYPE REF TO i.
    DATA ds TYPE REF TO ty_struc.
    DATA tab TYPE STANDARD TABLE OF i WITH EMPTY KEY.
    CLASS-DATA stat TYPE i.
    CONSTANTS con TYPE i VALUE 71.
    CONSTANTS: BEGIN OF cs, comp TYPE i VALUE 3, END OF cs.
    METHODS im RETURNING VALUE(r) TYPE i.
    METHODS run.
  PROTECTED SECTION.
    DATA pro TYPE i.
  PRIVATE SECTION.
    DATA pri TYPE i.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD im.
  ENDMETHOD.
  METHOD run.
    DATA rows TYPE ty_rows.
    READ TABLE rows INDEX 1 INTO DATA(row) COMPARING o->pri o->pro o->spr.
  ENDMETHOD.
ENDCLASS.
CONSTANTS one TYPE i VALUE 1.
CONSTANTS two TYPE i VALUE 2.
DATA t TYPE lcl=>ty_rows.
DATA w TYPE lcl=>ty_row.
DATA h TYPE STANDARD TABLE OF lcl=>ty_row WITH HEADER LINE.
DATA r TYPE STANDARD TABLE OF REF TO lcl WITH EMPTY KEY.
DATA o TYPE REF TO lcl.
DATA rj TYPE STANDARD TABLE OF REF TO lif WITH EMPTY KEY.
DATA j TYPE REF TO lif.
DATA rd TYPE STANDARD TABLE OF REF TO lcl=>ty_struc WITH EMPTY KEY.
DATA d TYPE REF TO lcl=>ty_struc.
`;

// a statement that does not parse is not seen by check_syntax
function messages(code: string): string[] {
  const reg = new Registry().addFile(new MemoryFile("zfoo.prog.abap", "REPORT zfoo." + header + code)).parse();
  const unknown = reg.getFirstObject() as any;
  for (const file of unknown.getABAPFiles()) {
    for (const statement of file.getStatements()) {
      expect(statement.get()).to.not.be.instanceof(Unknown, statement.concatTokens());
    }
  }
  return runProgram(header + code).map(i => i.getMessage());
}

describe("Syntax - READ TABLE, COMPARING with an attribute", () => {

  const valid = [
    "o->v", "n o->c+1(2) TRANSPORTING n", "o->v o->v k n", "o->v TRANSPORTING NO FIELDS",
    "o->sv", "o->stat", "o->con", "o->cs-comp", "o->lif~iv", "o->ali", "j->iv", "j->ico",
    "o->struc", "o->struc-f", "o->struc-c+1(1)", "o->struc-o->v", "s-o->v", "o->tab", "o->tab[]",
    "o->o2", "o->o2->v", "o->dr->*", "o->ds->f", "o->c+one(two)", "o->c(2)", "o->c+1(*)",
    "dr->*", "ds->f", "ds->*", "ds->*-f", "ds->*-c+1(1)", "ds->o->v", "s-o->o2->ds->*-c+1(1)",
  ];
  for (const operands of valid) {
    it(operands, () => {
      expect(messages(`READ TABLE t INDEX 1 INTO w COMPARING ${operands}.`)).to.deep.equal([]);
    });
  }

  const statements = [
    "READ TABLE t INDEX 1 INTO DATA(x) COMPARING o->v.",
    "READ TABLE t INDEX 1 USING KEY primary_key INTO w COMPARING o->v.",
    "READ TABLE t FROM w INTO w COMPARING o->v.",
    "READ TABLE t WITH KEY n = 1 INTO w COMPARING o->v n.",
    "READ TABLE t WITH KEY n = 1 BINARY SEARCH INTO w COMPARING o->v.",
    "READ TABLE t COMPARING o->v WITH KEY n = 1 INTO w.",
    "READ TABLE h INDEX 1 COMPARING o->v.",
    "READ TABLE r INDEX 1 INTO o COMPARING table_line->v.",
    "READ TABLE r INDEX 1 INTO o COMPARING table_line->c+1(2) table_line.",
    "READ TABLE rj INDEX 1 INTO j COMPARING table_line->iv.",
    "READ TABLE rd INDEX 1 INTO d COMPARING table_line->f table_line->* table_line->*-f table_line->o->v.",
  ];
  for (const statement of statements) {
    it(statement, () => {
      expect(messages(statement)).to.deep.equal([]);
    });
  }

  it("the class of the component is not known", () => {
    expect(messages(`
TYPES: BEGIN OF ty_void,
         o TYPE REF TO cl_not_known,
       END OF ty_void.
DATA tv TYPE STANDARD TABLE OF ty_void WITH EMPTY KEY.
DATA wv TYPE ty_void.
READ TABLE tv INDEX 1 INTO wv COMPARING o->v.`)).to.deep.equal([]);
  });

  it("generic row type, nothing is known about its components", () => {
    expect(messages(`
FORM generic USING p TYPE STANDARD TABLE.
  FIELD-SYMBOLS <w> TYPE any.
  READ TABLE p INDEX 1 INTO <w> COMPARING o->v.
ENDFORM.`)).to.deep.equal([]);
  });

  it("components named no and fields, and an attribute", () => {
    expect(messages(`
CLASS lcl_no DEFINITION.
  PUBLIC SECTION.
    METHODS run.
ENDCLASS.
CLASS lcl_no IMPLEMENTATION.
  METHOD run.
    TYPES: BEGIN OF ty_no,
             no     TYPE i,
             fields TYPE i,
             o      TYPE REF TO lcl,
           END OF ty_no.
    DATA tn TYPE STANDARD TABLE OF ty_no WITH EMPTY KEY.
    DATA wn TYPE ty_no.
    READ TABLE tn INDEX 1 INTO wn COMPARING no fields o->v TRANSPORTING NO FIELDS.
  ENDMETHOD.
ENDCLASS.`)).to.deep.equal([]);
  });

  const invalid: {operand: string, message: string}[] = [
    {operand: "o->nope", message: "Attribute or constant \"nope\" not found in \"lcl\""},
    {operand: "n o->nope", message: "Attribute or constant \"nope\" not found in \"lcl\""},
    {operand: "o->im", message: "Attribute or constant \"im\" not found in \"lcl\""},
    {operand: "o->pri", message: "Attribute \"pri\" is private and cannot be accessed"},
    {operand: "o->pro", message: "Attribute \"pro\" is protected and cannot be accessed"},
    {operand: "nope->v", message: "Component \"nope\" not found in structure"},
    {operand: "o->struc-nope", message: "Component \"nope\" not found in structure"},
    {operand: "n->v", message: "ComponentChain, not a reference"},
    {operand: "s->a", message: "ComponentChain, not a reference"},
    {operand: "dr->f", message: "ComponentChain, not a structure, IntegerType"},
    {operand: "o->*", message: "Not a data reference, cannot be dereferenced"},
    {operand: "g->*", message: "A generic reference cannot be dereferenced"},
  ];
  for (const {operand, message} of invalid) {
    it(operand + ", error", () => {
      expect(messages(`READ TABLE t INDEX 1 INTO w COMPARING ${operand}.`)).to.deep.equal([message]);
    });
  }

});
