import {expect} from "chai";
import {Registry} from "../../../src";
import {MemoryFile} from "../../../src/files/memory_file";
import {SyntaxLogic} from "../../../src/abap/5_syntax/syntax";
import {ReferenceType} from "../../../src/abap/5_syntax/_reference";
import {ISpaghettiScopeNode} from "../../../src/abap/5_syntax/_spaghetti_scope";
import {ABAPObject} from "../../../src/objects/_abap_object";
import {runProgram} from "./_syntax_utils";

const HEAD = `
CLASS lcl DEFINITION DEFERRED.
TYPES: BEGIN OF ty_in,
         a TYPE i,
         b TYPE c LENGTH 5,
       END OF ty_in.
TYPES tt TYPE STANDARD TABLE OF ty_in WITH EMPTY KEY.
TYPES: BEGIN OF ty_s,
         x    TYPE i,
         str  TYPE string,
         in   TYPE ty_in,
         t    TYPE tt,
         rin  TYPE REF TO ty_in,
         ri   TYPE REF TO i,
         o    TYPE REF TO lcl,
         d    TYPE REF TO data,
       END OF ty_s.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    TYPES ty_p TYPE ty_s.
    CLASS-DATA stat TYPE i.
    DATA attr TYPE i.
    DATA t TYPE tt.
    DATA next TYPE REF TO lcl.
    DATA rs TYPE REF TO ty_s.
    METHODS num RETURNING VALUE(r) TYPE i.
    METHODS imp IMPORTING p TYPE i.
    METHODS ex EXPORTING e TYPE i.
    METHODS getr RETURNING VALUE(r) TYPE REF TO ty_s.
    METHODS getd RETURNING VALUE(r) TYPE REF TO data.
    METHODS geto RETURNING VALUE(r) TYPE REF TO lcl.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD num.
  ENDMETHOD.
  METHOD imp.
  ENDMETHOD.
  METHOD ex.
  ENDMETHOD.
  METHOD getr.
  ENDMETHOD.
  METHOD getd.
  ENDMETHOD.
  METHOD geto.
  ENDMETHOD.
ENDCLASS.
DATA r TYPE REF TO ty_s.
DATA d TYPE REF TO data.
DATA n TYPE i.
DATA s TYPE string.
DATA c5 TYPE c LENGTH 5.
DATA in TYPE ty_in.
DATA tab TYPE tt.
DATA ob TYPE REF TO object.
DATA l TYPE REF TO lcl.
DATA vo TYPE REF TO zcl_void.
FIELD-SYMBOLS <a> TYPE any.

START-OF-SELECTION.
  `;

describe("syntax.ts, a component of a data reference behind CAST or a method call", () => {
  const ok = [
    "n = CAST ty_s( r )->x.",
    "n = CAST ty_s( d )->x.",
    "s = CAST ty_s( r )->str.",
    "in = CAST ty_s( r )->in.",
    "n = CAST ty_s( r )->in-a.",
    "tab = CAST ty_s( r )->t.",
    "tab = CAST ty_s( r )->t[].",
    "c5 = CAST ty_s( r )->in-b+1(2).",
    "s = CAST ty_s( r )->str(3).",
    "n = CAST ty_s( r )->rin->a.",
    "in = CAST ty_s( r )->rin->*.",
    "n = CAST ty_s( r )->rin->*-a.",
    "n = CAST ty_s( r )->ri->*.",
    "n = CAST ty_s( r )->d->*.",
    "n = CAST ty_s( r )->o->attr.",
    "n = CAST ty_s( r )->o->stat.",
    "n = CAST ty_s( r )->o->num( ).",
    "n = CAST ty_s( LET q = r IN q )->x.",
    "n = CAST ty_s( CAST ty_s( d ) )->x.",
    "n = CAST ty_in( CAST ty_s( r )->rin )->a.",
    "n = CAST lcl=>ty_p( d )->x.",
    "n = CAST ty_s-in( d )->a.",
    "n = CAST i( d )->*.",
    // the type of the component
    "DATA(z) = CAST ty_s( r )->in. n = z-a.",
    "DATA(z) = CAST ty_s( r )->rin. n = z->a.",
    // operand positions
    "n = CAST ty_s( r )->x + CAST ty_s( r )->in-a * 2.",
    "n = - CAST ty_s( r )->x.",
    "s = CAST ty_s( r )->str && |{ CAST ty_s( r )->x }|.",
    "n = lines( CAST ty_s( r )->t ).",
    "n = COND #( WHEN n = 2 THEN CAST ty_s( r )->x ).",
    "in = VALUE #( a = CAST ty_s( r )->x ).",
    "l->imp( CAST ty_s( r )->x ).",
    "l->imp( p = CAST ty_s( r )->x ).",
    "IF CAST ty_s( r )->x = 1. ENDIF.",
    "IF CAST ty_s( r )->rin IS BOUND. ENDIF.",
    "CASE CAST ty_s( r )->x. WHEN 1. ENDCASE.",
    "LOOP AT CAST ty_s( r )->t INTO in. ENDLOOP.",
    "READ TABLE CAST ty_s( r )->t INTO in INDEX 1.",
    "APPEND CAST ty_s( r )->in TO tab.",
    "tab = VALUE #( FOR q IN CAST ty_s( r )->t ( q ) ).",
    // targets
    "CAST ty_s( d )->x = 1.",
    "CAST ty_s( d )->in-a = 1.",
    "CAST ty_s( d )->rin->a = 1.",
    "CLEAR CAST ty_s( d )->x.",
    "ASSIGN CAST ty_s( d )->x TO <a>.",
    "l->ex( IMPORTING e = CAST ty_s( d )->x ).",
    // methods and attributes
    "n = l->getr( )->x.",
    "n = l->getr( )->in-a.",
    "n = l->getr( )->rin->a.",
    "n = l->getr( )->o->attr.",
    "n = l->geto( )->rs->x.",
    "n = CAST lcl( ob )->rs->x.",
    // classes
    "n = CAST lcl( ob )->attr.",
    "n = CAST lcl( ob )->next->attr.",
    "n = CAST lcl( ob )->num( ).",
    // void types
    "n = CAST void_type( d )->x.",
    "n = CAST void_type( d )->x-y->z.",
    "n = CAST zcl_void( vo )->x-y.",
    "n = vo->get( )->x.",
  ];
  for (const statement of ok) {
    it("ok: " + statement, () => {
      const issues = runProgram(HEAD + statement, [], undefined, "^(?!(VOID|ZCL_VOID))");
      expect(issues.map(i => i.getMessage()).join()).to.equal("");
    });
  }

  const errors: {[statement: string]: string} = {
    "n = CAST ty_s( r )->nope.": `Component "nope" not found`,
    "n = CAST ty_s( r )->table_line.": `Component "table_line" not found`,
    "n = CAST ty_s( r )->in-nope.": `Component "nope" not found`,
    "n = CAST ty_s( r )->rin->nope.": `Component "nope" not found`,
    "n = CAST ty_s( r )->o->nope.": `"nope" not found`,
    "n = CAST ty_s( r )->x-a.": "not a structure",
    "n = CAST ty_s( r )->rin-a.": "not a structure",
    "n = CAST ty_s( r )->in->a.": "not a reference",
    "n = CAST ty_s( r )->x->*.": "not a reference",
    "n = CAST ty_s( r )->o->*.": "cannot be dereferenced",
    "n = CAST ty_s( r )->ri->x.": "not structured",
    "n = CAST ty_s( r )->d->x.": "not structured",
    "n = CAST i( d )->x.": "not structured",
    "n = CAST string( d )->x.": "not structured",
    "n = CAST tt( d )->a.": "not structured",
    "n = CAST data( r )->x.": "not structured",
    "n = CAST ty_s( r )=>x.": `"=>" is only possible`,
    "n = CAST ty_s( r )->rin=>a.": `"=>" is only possible`,
    "n = CAST ty_s( r )->o=>stat.": `"=>" is only possible`,
    "n = CAST lcl( l )=>stat.": `"=>" is only possible`,
    "n = l->geto( )->next=>stat.": `"=>" is only possible`,
    "in = CAST ty_s( r )->t[ 1 ].": "table expression is not possible",
    "n = CAST lcl( l )->t[ 1 ]-a.": "table expression is not possible",
    "n = l->getr( )->t[ 1 ]-a.": "table expression is not possible",
    "n = l->getr( )->nope.": `Component "nope" not found`,
    "n = l->getd( )->x.": "not structured",
    "n = l->num( )->x.": "Not a reference",
    "n = NEW ty_s( x = 1 )->x.": "NEW cannot be dereferenced directly",
    "n = NEW ty_s( x = 1 )->in-a.": "NEW cannot be dereferenced directly",
    "n = NEW ty_s( )->nope.": "NEW cannot be dereferenced directly",
    // the type of the component
    "in = CAST ty_s( r )->x.": "Incompatible types",
    "n = CAST ty_s( r )->in.": "Incompatible types",
    "DATA(z) = CAST ty_s( r )->in. n = z-nope.": `Component "nope" not found`,
    // targets
    "CAST ty_s( d )->nope = 1.": `Component "nope" not found`,
    "CAST i( d )->x = 1.": "not structured",
  };
  for (const [statement, message] of Object.entries(errors)) {
    it("error: " + statement, () => {
      const issues = runProgram(HEAD + statement);
      expect(issues.length).to.equal(1, issues.map(i => i.getMessage()).join());
      expect(issues[0].getMessage()).to.contain(message);
    });
  }

  it("the attribute of a class behind the component has its reference", () => {
    const abap = HEAD + "n = CAST ty_s( r )->o->attr.";
    const reg = new Registry().addFile(new MemoryFile("zfoobar.prog.abap", abap)).parse();
    const spaghetti = new SyntaxLogic(reg, reg.getFirstObject() as ABAPObject).run().spaghetti;
    const reads: string[] = [];
    const collect = (node: ISpaghettiScopeNode) => {
      for (const reference of node.getData().references) {
        if (reference.referenceType === ReferenceType.DataReadReference) {
          reads.push(reference.position.getName());
        }
      }
      node.getChildren().forEach(collect);
    };
    collect(spaghetti.getTop());
    expect(reads).to.deep.equal(["r", "attr"]);
  });
});
