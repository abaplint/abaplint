import {expect} from "chai";
import {Registry} from "../../../src";
import {MemoryFile} from "../../../src/files/memory_file";
import {SyntaxLogic} from "../../../src/abap/5_syntax/syntax";
import {ReferenceType} from "../../../src/abap/5_syntax/_reference";
import {ISpaghettiScopeNode} from "../../../src/abap/5_syntax/_spaghetti_scope";
import {ABAPObject} from "../../../src/objects/_abap_object";
import {Unknown} from "../../../src/abap/2_statements/statements/_statement";
import {runProgram} from "./_syntax_utils";

const HEAD = `
CLASS lcl DEFINITION DEFERRED.
TYPES: BEGIN OF ty_d,
         z TYPE i,
       END OF ty_d.
TYPES: BEGIN OF ty_in,
         a TYPE i,
         d TYPE ty_d,
       END OF ty_in.
TYPES tt TYPE STANDARD TABLE OF ty_in WITH EMPTY KEY.
TYPES: BEGIN OF ty_s,
         x   TYPE i,
         c   TYPE c LENGTH 10,
         in  TYPE ty_in,
         ref TYPE REF TO ty_in,
         t   TYPE tt,
         o   TYPE REF TO lcl,
         dr  TYPE REF TO data,
       END OF ty_s.
TYPES ty_c TYPE c LENGTH 10.
TYPES ty_r TYPE REF TO ty_s.
TYPES ty_ro TYPE REF TO lcl.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    DATA attr TYPE i.
    DATA ar TYPE REF TO ty_s.
    CLASS-METHODS getr IMPORTING p TYPE i OPTIONAL RETURNING VALUE(r) TYPE REF TO ty_s.
    CLASS-METHODS gett RETURNING VALUE(r) TYPE REF TO tt.
    CLASS-METHODS getc RETURNING VALUE(r) TYPE REF TO ty_c.
    CLASS-METHODS getd RETURNING VALUE(r) TYPE REF TO data.
    CLASS-METHODS getrr RETURNING VALUE(r) TYPE REF TO ty_r.
    CLASS-METHODS getro RETURNING VALUE(r) TYPE REF TO ty_ro.
    CLASS-METHODS take IMPORTING i TYPE i.
    CLASS-METHODS takec IMPORTING c TYPE clike.
    CLASS-METHODS take10 IMPORTING c TYPE ty_c.
    CLASS-METHODS gets RETURNING VALUE(r) TYPE ty_s.
    METHODS constructor IMPORTING i TYPE i OPTIONAL.
    METHODS inst RETURNING VALUE(r) TYPE REF TO ty_s.
    METHODS self RETURNING VALUE(r) TYPE REF TO lcl.
    METHODS num RETURNING VALUE(r) TYPE i.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD getr.
  ENDMETHOD.
  METHOD gett.
  ENDMETHOD.
  METHOD getc.
  ENDMETHOD.
  METHOD getd.
  ENDMETHOD.
  METHOD getrr.
  ENDMETHOD.
  METHOD getro.
  ENDMETHOD.
  METHOD take.
  ENDMETHOD.
  METHOD takec.
  ENDMETHOD.
  METHOD take10.
  ENDMETHOD.
  METHOD gets.
  ENDMETHOD.
  METHOD constructor.
  ENDMETHOD.
  METHOD self.
  ENDMETHOD.
  METHOD num.
  ENDMETHOD.
  METHOD inst.
    DATA(m) = me->inst( )->*-x.
    m = inst( )->*-x.
    m = getr( 1 )->*-in-a.
  ENDMETHOD.
ENDCLASS.
DATA r TYPE REF TO ty_s.
DATA d TYPE REF TO data.
DATA rr TYPE REF TO ty_r.
DATA ro TYPE REF TO ty_ro.
DATA rt TYPE REF TO tt.
DATA l TYPE REF TO lcl.
DATA n TYPE i.
DATA s TYPE string.
DATA off TYPE i.
DATA len TYPE i.
DATA c10 TYPE c LENGTH 10.
DATA in TYPE ty_in.
DATA itab TYPE tt.
DATA tab TYPE STANDARD TABLE OF ty_r WITH EMPTY KEY.
DATA tabs TYPE STANDARD TABLE OF ty_s WITH EMPTY KEY.
FIELD-SYMBOLS <a> TYPE any.
`;

// a statement that does not parse has no findings, so this is checked too
function expectParsed(abap: string): void {
  const reg = new Registry().addFile(new MemoryFile("zfoobar.prog.abap", abap)).parse();
  const statements = (reg.getFirstObject() as ABAPObject).getABAPFiles()[0].getStatements();
  expect(statements.filter(s => s.get() instanceof Unknown).map(s => s.concatTokens()).join()).to.equal("");
}

describe("syntax, what follows ->* of a CAST or a method call", () => {

  const ok = [
    // components
    "n = CAST ty_s( r )->*-x.",
    "n = lcl=>getr( )->*-x.",
    "n = CAST ty_s( r )->*-in-a.",
    "n = CAST ty_s( r )->*-in-d-z.",
    "n = CAST ty_s( r )->*-ref->a.",
    "in = CAST ty_s( r )->*-ref->*.",
    "n = CAST ty_s( r )->*-ref->*-a.",
    "n = CAST ty_s( r )->*-dr->*.",
    "n = CAST ty_s( r )->*-o->attr.",
    "n = CAST ty_s( r )->*-o->ar->*-x.",
    "itab = CAST ty_s( r )->*-t.",
    "itab = CAST ty_s( r )->*-t[].",
    "itab = CAST tt( rt )->*[].",
    "itab = lcl=>gett( )->*[].",
    // offset and length
    "s = CAST ty_s( r )->*-c+1(2).",
    "s = CAST ty_s( r )->*-c+1.",
    "s = CAST ty_s( r )->*-c(2).",
    "s = CAST ty_s( r )->*-c+1(*).",
    "s = CAST ty_s( r )->*-c+off(len).",
    "s = CAST ty_s( r )->*-c+off.",
    "s = CAST ty_s( r )->*-c(len).",
    "s = CAST string( d )->*+1(1).",
    "s = CAST string( d )->*+1.",
    "s = CAST string( d )->*(1).",
    "s = CAST string( d )->*+off(len).",
    "s = CAST string( d )->*+1(*).",
    "s = CAST string( d )->*(*).",
    "s = lcl=>getc( )->*+1(2).",
    "s = lcl=>getr( )->*-c+1(2).",
    "s = lcl=>getd( )->*+1(1).",
    "s = CAST data( d )->*+1(1).",
    // a reference to a reference
    "n = CAST ty_r( rr )->*->x.",
    "n = CAST ty_r( rr )->*->*-x.",
    "n = lcl=>getrr( )->*->x.",
    "n = lcl=>getrr( )->*->*-x.",
    "n = CAST ty_ro( ro )->*->attr.",
    "n = lcl=>getro( )->*->attr.",
    // calls in front
    "n = lcl=>getr( p = 1 )->*-x.",
    "n = lcl=>getr( 1 )->*-in-a.",
    "n = l->inst( )->*-x.",
    "n = l->self( )->inst( )->*-x.",
    "n = l->self( )->ar->*-x.",
    "n = NEW lcl( )->inst( )->*-x.",
    "n = CAST lcl( l )->inst( )->*-x.",
    "n = CAST lcl( l )->ar->*-x.",
    // calls behind
    "n = CAST ty_s( r )->*-o->num( ).",
    "n = CAST ty_s( r )->*-o->num( ) + 1.",
    "n = CAST ty_s( r )->*-o->self( )->attr.",
    "n = CAST ty_s( r )->*-o->inst( )->*-x.",
    "n = lcl=>getr( )->*-o->num( ).",
    "n = CAST ty_ro( ro )->*->num( ).",
    "n = lcl=>getro( )->*->num( ).",
    "CAST ty_s( r )->*-o->num( ).",
    "lcl=>getr( )->*-o->num( ).",
    "CAST ty_ro( ro )->*->num( ).",
    "lcl=>getro( )->*->num( ).",
    // a component of the result in front
    "n = lcl=>gets( )-ref->*-a.",
    // dynamic names
    "n = CAST ty_s( r )->*-ref->('A').",
    "n = CAST ty_s( r )->*-ref->(s).",
    "n = lcl=>getr( )->*-ref->('A').",
    // table expressions
    "n = tab[ 1 ]->*-x.",
    "s = tab[ 1 ]->*-c+1(1).",
    "n = tabs[ 1 ]-ref->*-a.",
    // the type of what is read
    "DATA(z) = CAST ty_s( r )->*-in. n = z-a.",
    "DATA(z) = CAST ty_s( r )->*-ref. n = z->a.",
    "DATA(z) = CAST ty_r( rr )->*->*. n = z-x.",
    "DATA(z) = CAST ty_s( r )->*-o->self( ). n = z->attr.",
    // operand positions
    "n = CAST ty_s( r )->*-x + 1.",
    "n = 1 + lcl=>getr( )->*-x * 2.",
    "n = - CAST ty_s( r )->*-x.",
    "s = CAST ty_s( r )->*-c && lcl=>getr( )->*-c+1(2).",
    "s = |{ CAST ty_s( r )->*-x } { lcl=>getr( )->*-c+1(2) }|.",
    "lcl=>take( CAST ty_s( r )->*-x ).",
    "lcl=>take( i = lcl=>getr( )->*-x ).",
    "lcl=>takec( CAST ty_s( r )->*-c+1(2) ).",
    "lcl=>takec( c = CAST string( d )->*+1(1) ).",
    "lcl=>take10( CAST ty_s( r )->*-c ).",
    "lcl=>take10( CAST ty_s( r )->*-c+1(len) ).",
    "lcl=>take10( CAST ty_c( d )->*+off(len) ).",
    "lcl=>take10( lcl=>getr( )->*-c+1(2) ).",
    "IF CAST ty_s( r )->*-x = 1. ENDIF.",
    "IF 1 = lcl=>getr( )->*-x AND CAST ty_s( r )->*-c+1(1) IS INITIAL. ENDIF.",
    "IF lcl=>getr( )->*-o IS BOUND. ENDIF.",
    "n = COND #( WHEN CAST ty_s( r )->*-x > 1 THEN lcl=>getr( )->*-x ).",
    "DATA(b) = xsdbool( CAST ty_s( r )->*-x = 1 ).",
    "CASE CAST ty_s( r )->*-x. WHEN 1. ENDCASE.",
    "CASE n. WHEN lcl=>getr( )->*-x. ENDCASE.",
    "DO CAST ty_s( r )->*-x TIMES. ENDDO.",
    "LOOP AT CAST ty_s( r )->*-t INTO in. ENDLOOP.",
    "LOOP AT lcl=>getr( )->*-t INTO in. ENDLOOP.",
    "READ TABLE CAST ty_s( r )->*-t INTO in INDEX 1.",
    "READ TABLE lcl=>getr( )->*-t INTO in INDEX 1.",
    "WRITE CAST ty_s( r )->*-x.",
    "WRITE / lcl=>getr( )->*-c+1(2).",
    "l = NEW lcl( CAST ty_s( r )->*-x ).",
    "l = NEW #( i = lcl=>getr( )->*-x ).",
    "n = lines( CAST ty_s( r )->*-t ).",
    "n = strlen( CAST ty_s( r )->*-c+1(2) ).",
    "in = VALUE #( a = CAST ty_s( r )->*-x ).",
    "itab = VALUE #( FOR y IN lcl=>getr( )->*-t ( y ) ).",
    "n = CONV i( lcl=>getr( )->*-c+1(2) ).",
    "in = CORRESPONDING #( CAST ty_s( r )->*-in ).",
    "APPEND CAST ty_s( r )->*-in TO itab.",
    "APPEND LINES OF lcl=>getr( )->*-t TO itab.",
    "n = itab[ CAST ty_s( r )->*-x ]-a.",
    "SELECT SINGLE field FROM voided WHERE field = @( CAST ty_s( r )->*-c+1(3) ) INTO @c10.",
    "SELECT SINGLE field FROM voided WHERE field = @( lcl=>getr( )->*-c ) INTO @c10.",
    // targets
    "CAST ty_s( r )->*-x = 1.",
    "CAST ty_s( r )->*-c+1(1) = 'A'.",
    "CAST ty_s( r )->*-in-a += 1.",
    "CAST ty_s( r )->*-ref->a = 1.",
    "CAST ty_s( r )->*-o->attr = 1.",
    "CAST ty_ro( ro )->*->attr = 1.",
    "ASSIGN CAST ty_s( r )->*-x TO <a>.",
    // void types
    "n = CAST voided( d )->*-x.",
    "n = CAST voided( d )->*-x-y->z.",
    "s = CAST voided( d )->*+1(1).",
    "n = CAST voided( d )->*-o->m( ).",
    "n = voided=>get( )->*-x.",
    "n = voided=>get( )->*-o->m( )->*-x.",
  ];
  for (const statement of ok) {
    it("ok: " + statement, () => {
      expectParsed(HEAD + statement);
      const issues = runProgram(HEAD + statement, [], undefined, "^(?!VOIDED)");
      expect(issues.map(i => i.getMessage()).join()).to.equal("");
    });
  }

  const errors: {[statement: string]: string} = {
    "n = CAST ty_s( r )->*-nope.": `Component "nope" not found`,
    "n = lcl=>getr( )->*-nope.": `Component "nope" not found`,
    "n = CAST ty_s( r )->*-in-nope.": `Component "nope" not found`,
    "n = CAST ty_s( r )->*-table_line-x.": `Component "table_line" not found`,
    "n = CAST ty_s( r )->*-o->nope.": `"nope" not found`,
    "n = CAST ty_s( r )->*-o->nope( ).": `"nope" not found`,
    "n = CAST ty_s( r )->*-in->num( ).": `"num" not found`,
    "n = CAST i( d )->*-x.": "Not a structure",
    "n = CAST data( d )->*-x.": "Not a structure",
    "n = lcl=>getd( )->*-x.": "Not a structure",
    "n = CAST tt( rt )->*-a.": "Not a structure",
    "n = CAST lcl( l )->*-attr.": "cannot be dereferenced",
    "n = l->self( )->*-attr.": "cannot be dereferenced",
    "n = CAST ty_s( r )->*->x.": "Not a reference",
    "n = CAST ty_s( r )->*-x->*.": "not a reference",
    "n = CAST ty_s( r )->*-in->a.": "not a reference",
    "n = CAST ty_s( r )->*-o-attr.": "not a structure",
    "n = CAST ty_s( r )->*-o=>attr.": `"=>" is only possible`,
    "n = CAST ty_s( r )->*-dr->*-x.": "not a structure",
    "n = CAST ty_s( r )->*-t[ 1 ]-a.": "table expression is not possible",
    "in = CAST ty_s( r )->*-t[ 1 ].": "table expression is not possible",
    // offset and length
    "s = CAST ty_c( d )->*+20(1).": "Offset 20 is outside",
    "s = CAST ty_c( d )->*(11).": "Length 11 exceeds",
    "s = CAST ty_c( d )->*(0).": "must be greater than 0",
    "s = CAST ty_s( r )->*-c+20(1).": "Offset 20 is outside",
    "s = CAST ty_s( r )->*-x+1(1).": "does not permit substrings",
    "s = CAST i( d )->*+1(1).": "does not permit substrings",
    "s = lcl=>getr( )->*-c+20(2).": "Offset 20 is outside",
    "s = CAST ty_s( r )->*+1(1).": "Incompatible types",
    "lcl=>take10( CAST ty_s( r )->*-c+1(2) ).": "not compatible",
    "lcl=>take( CAST ty_s( r )->*-c+1(len) ).": "not compatible",
    "lcl=>take10( CAST string( d )->*+1(len) ).": "not compatible",
    // the table body
    "n = CAST ty_s( r )->*-x[].": "only possible behind an internal table",
    "n = CAST i( d )->*[].": "only possible behind an internal table",
    // NEW
    "n = NEW ty_s( x = 1 )->*-x.": "NEW cannot be dereferenced directly",
    "s = NEW string( )->*+1(1).": "NEW cannot be dereferenced directly",
    "n = NEW ty_s( )->*-o->num( ).": "NEW cannot be dereferenced directly",
    // the type of what is read
    "in = CAST ty_s( r )->*-x.": "Incompatible types",
    "n = CAST ty_s( r )->*-in.": "Incompatible types",
    "DATA(z) = CAST ty_s( r )->*-in. n = z-nope.": `Component "nope" not found`,
    // targets
    "CAST ty_s( d )->*-nope = 1.": `Component "nope" not found`,
  };
  for (const [statement, message] of Object.entries(errors)) {
    it("error: " + statement, () => {
      expectParsed(HEAD + statement);
      const issues = runProgram(HEAD + statement);
      expect(issues.length).to.equal(1, issues.map(i => i.getMessage()).join());
      expect(issues[0].getMessage()).to.contain(message);
    });
  }

  const reads: {[statement: string]: string[]} = {
    "n = CAST ty_s( r )->*-x.": ["r"],
    "n = CAST ty_s( r )->*-o->attr.": ["r", "attr"],
    "n = CAST ty_ro( ro )->*->attr.": ["ro", "attr"],
    "s = CAST ty_s( r )->*-c+off(len).": ["r", "off", "len"],
    "s = CAST ty_c( d )->*+off(len).": ["d", "off", "len"],
  };
  for (const [statement, expected] of Object.entries(reads)) {
    it("read references: " + statement, () => {
      const reg = new Registry().addFile(new MemoryFile("zfoobar.prog.abap", HEAD + statement)).parse();
      const spaghetti = new SyntaxLogic(reg, reg.getFirstObject() as ABAPObject).run().spaghetti;
      const found: string[] = [];
      const collect = (node: ISpaghettiScopeNode) => {
        for (const reference of node.getData().references) {
          if (reference.referenceType === ReferenceType.DataReadReference && reference.position.getName() !== "me") {
            found.push(reference.position.getName());
          }
        }
        node.getChildren().forEach(collect);
      };
      collect(spaghetti.getTop());
      expect(found).to.deep.equal(expected);
    });
  }
});
