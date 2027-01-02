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
TYPES: BEGIN OF ty_in,
         a TYPE i,
       END OF ty_in.
TYPES tt TYPE STANDARD TABLE OF ty_in WITH EMPTY KEY.
TYPES: BEGIN OF ty_s,
         x  TYPE i,
         c  TYPE c LENGTH 10,
         in TYPE ty_in,
         ri TYPE REF TO ty_in,
         t  TYPE tt,
         o  TYPE REF TO lcl,
       END OF ty_s.
TYPES ty_rs TYPE REF TO ty_s.
TYPES tts TYPE STANDARD TABLE OF ty_s WITH EMPTY KEY.
TYPES ty_c4 TYPE c LENGTH 4.
TYPES: BEGIN OF ENUM en, e1, e2, END OF ENUM en.
TYPES: BEGIN OF ENUM ec BASE TYPE ty_c4, c1 VALUE IS INITIAL, c2 VALUE 'A', END OF ENUM ec.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    DATA attr TYPE i.
    DATA name TYPE string.
    DATA ar TYPE REF TO ty_s.
    DATA as TYPE ty_s.
    CLASS-METHODS getr IMPORTING p TYPE i OPTIONAL RETURNING VALUE(r) TYPE REF TO ty_s.
    CLASS-METHODS gets RETURNING VALUE(r) TYPE ty_s.
    CLASS-METHODS geti RETURNING VALUE(r) TYPE i.
    CLASS-METHODS gett RETURNING VALUE(r) TYPE tts.
    CLASS-METHODS getd RETURNING VALUE(r) TYPE REF TO data.
    CLASS-METHODS geto RETURNING VALUE(r) TYPE REF TO object.
    CLASS-METHODS getri RETURNING VALUE(r) TYPE REF TO i.
    CLASS-METHODS getrt RETURNING VALUE(r) TYPE REF TO tts.
    CLASS-METHODS getrr RETURNING VALUE(r) TYPE REF TO ty_rs.
    CLASS-METHODS self RETURNING VALUE(r) TYPE REF TO lcl.
    CLASS-METHODS take IMPORTING i TYPE i.
    CLASS-METHODS takes IMPORTING s TYPE string.
    CLASS-METHODS takein IMPORTING s TYPE ty_in.
    CLASS-METHODS takeo IMPORTING s TYPE REF TO lcl.
    CLASS-METHODS taket IMPORTING s TYPE tt.
    METHODS constructor IMPORTING i TYPE i OPTIONAL.
    METHODS inst RETURNING VALUE(r) TYPE REF TO ty_s.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD getr.
  ENDMETHOD.
  METHOD gets.
  ENDMETHOD.
  METHOD geti.
  ENDMETHOD.
  METHOD gett.
  ENDMETHOD.
  METHOD getd.
  ENDMETHOD.
  METHOD geto.
  ENDMETHOD.
  METHOD getri.
  ENDMETHOD.
  METHOD getrt.
  ENDMETHOD.
  METHOD getrr.
  ENDMETHOD.
  METHOD self.
  ENDMETHOD.
  METHOD take.
  ENDMETHOD.
  METHOD takes.
  ENDMETHOD.
  METHOD takein.
  ENDMETHOD.
  METHOD takeo.
  ENDMETHOD.
  METHOD taket.
  ENDMETHOD.
  METHOD constructor.
  ENDMETHOD.
  METHOD inst.
    DATA wb TYPE ty_in.
    wb = getr( )->(name).
    wb = me->inst( )->(me->name).
    wb = gets( )-(name).
  ENDMETHOD.
ENDCLASS.
DATA r TYPE REF TO ty_s.
DATA rr TYPE REF TO ty_rs.
DATA d TYPE REF TO data.
DATA l TYPE REF TO lcl.
DATA wa TYPE ty_in.
DATA n TYPE i.
DATA i8 TYPE int8.
DATA s TYPE string.
DATA c10 TYPE c LENGTH 10.
DATA dat TYPE d.
DATA tim TYPE t.
DATA num TYPE n LENGTH 3.
DATA x4 TYPE x LENGTH 4.
DATA xs TYPE xstring.
DATA f TYPE f.
DATA pk TYPE p LENGTH 5 DECIMALS 2.
DATA d34 TYPE decfloat34.
DATA ut TYPE utclong.
DATA e TYPE en.
DATA ee TYPE ec.
DATA itab TYPE tt.
DATA st TYPE ty_s.
DATA tab TYPE tts.
DATA hl TYPE STANDARD TABLE OF ty_c4 WITH HEADER LINE.
DATA hi TYPE STANDARD TABLE OF i WITH HEADER LINE.
DATA: BEGIN OF nm,
        c TYPE c LENGTH 30,
        s TYPE string,
        n TYPE i,
      END OF nm.
DATA: BEGIN OF chars,
        a TYPE c LENGTH 2,
        b TYPE c LENGTH 2,
      END OF chars.
DATA: BEGIN OF deep,
        a TYPE c LENGTH 2,
        b TYPE string,
      END OF deep.
CONSTANTS co TYPE c LENGTH 2 VALUE 'IN'.
FIELD-SYMBOLS <a> TYPE any.
FIELD-SYMBOLS <d> TYPE data.
FIELD-SYMBOLS <c> TYPE clike.
FIELD-SYMBOLS <cs> TYPE csequence.
FIELD-SYMBOLS <s> TYPE simple.
FIELD-SYMBOLS <n> TYPE n.
FIELD-SYMBOLS <num> TYPE numeric.
FIELD-SYMBOLS <p> TYPE p.
FIELD-SYMBOLS <x> TYPE xsequence.
FIELD-SYMBOLS <t> TYPE ANY TABLE.
`;

// a statement that does not parse has no findings, so this is checked too
function expectParsed(abap: string): void {
  const reg = new Registry().addFile(new MemoryFile("zfoobar.prog.abap", abap)).parse();
  const statements = (reg.getFirstObject() as ABAPObject).getABAPFiles()[0].getStatements();
  expect(statements.filter(s => s.get() instanceof Unknown).map(s => s.concatTokens()).join()).to.equal("");
}

describe("syntax, a dynamic component behind CAST or a method call", () => {

  // the names that are possible behind an arrow, and behind a dash
  const names = ["'IN'", "`IN`", "'NOPE'", "co", "s", "c10", "nm-c", "nm-s", "l->name", "dat", "tim", "num", "chars", "hl", "sy-uname",
    "<a>", "<d>", "<c>", "<cs>", "<s>", "<n>", "d->*"];
  // a number is the position of the component, possible behind a dash only
  const numbers = ["1", "n", "i8", "nm-n", "sy-tabix", "e", "hi"];
  const noNames = ["nm", "deep", "r", "l", "st", "tab", "x4", "xs", "f", "pk", "d34", "ut", "ee", "<num>", "<p>", "<x>", "<t>"];

  const ok = [
    ...names.map(name => `wa = CAST ty_s( r )->(${name}).`),
    ...names.map(name => `wa = lcl=>getr( )->(${name}).`),
    ...names.map(name => `wa = lcl=>gets( )-(${name}).`),
    ...numbers.map(name => `wa = lcl=>gets( )-(${name}).`),
    // what is in front
    "wa = lcl=>getr( 1 )->('IN').",
    "wa = lcl=>getr( p = 1 )->(s).",
    "wa = l->inst( )->('IN').",
    "wa = lcl=>self( )->inst( )->('IN').",
    "wa = lcl=>self( )->ar->('IN').",
    "wa = CAST lcl( l )->ar->('IN').",
    "wa = lcl=>self( )->as-('IN').",
    "n = lcl=>gets( )-in-('A').",
    "n = lcl=>gets( )-ri->('A').",
    "n = lcl=>gets( )-o->('ATTR').",
    "n = CAST ty_s( r )->in-('A').",
    "n = CAST ty_s( r )->ri->('A').",
    "n = CAST ty_rs( rr )->*->('X').",
    "n = lcl=>getrr( )->*->('X').",
    "n = lcl=>self( )->('ATTR').",
    "n = CAST lcl( l )->('ATTR').",
    "n = NEW lcl( )->('ATTR').",
    "n = lcl=>geto( )->('ATTR').",
    "n = CAST object( l )->('ATTR').",
    "n = lcl=>getd( )->('A').",
    "n = CAST data( d )->('A').",
    "wa = tab[ 1 ]-('IN').",
    "wa = tab[ 1 ]-ri->('A').",
    // what is behind
    "wa = CAST ty_s( r )->('RI')->*.",
    "wa = lcl=>getr( )->('RI')->*.",
    "wa = lcl=>gets( )-('RI')->*.",
    "wa = lcl=>gets( )-(n)->*.",
    "wa = lcl=>geto( )->('RI')->*.",
    "n = CAST ty_s( r )->('IN')-('A').",
    "n = lcl=>getr( )->('IN')-('A').",
    "n = lcl=>gets( )-('IN')-('A').",
    "n = CAST ty_s( r )->('RI')->('A').",
    "n = lcl=>getr( )->('RI')->('A').",
    "n = lcl=>gets( )-('RI')->('A').",
    // operand positions
    "s = CAST ty_s( r )->('IN').",
    "itab = CAST ty_s( r )->('T').",
    "l = lcl=>getr( )->('O').",
    "wa = ( lcl=>getr( )->('IN') ).",
    "n = 1 + CAST ty_s( r )->('X') * 2.",
    "n = ( CAST ty_s( r )->('X') + 1 ) * 2.",
    "s = |{ CAST ty_s( r )->('C') }|.",
    "s = CAST ty_s( r )->('C') && 'A'.",
    "IF CAST ty_s( r )->('X') = 1. ENDIF.",
    "lcl=>take( CAST ty_s( r )->('X') ).",
    "lcl=>take( i = lcl=>gets( )-('X') ).",
    "lcl=>takes( lcl=>gets( )-('C') ).",
    "lcl=>takein( lcl=>getr( )->('IN') ).",
    "lcl=>takeo( lcl=>getr( )->('O') ).",
    "lcl=>taket( CAST ty_s( r )->('T') ).",
    "l = NEW lcl( CAST ty_s( r )->('X') ).",
    "l = NEW #( i = lcl=>getr( )->('X') ).",
    "wa = VALUE #( a = lcl=>getr( )->('X') ).",
    "WRITE / CAST ty_s( r )->('X').",
    // targets
    "CAST ty_s( r )->('IN') = wa.",
    "CAST ty_s( r )->('RI')->* = wa.",
    "CAST ty_s( r )->('X') += 1.",
    "CLEAR CAST ty_s( r )->('X').",
    "ASSIGN CAST ty_s( r )->('X') TO <a>.",
    "ASSIGN CAST ty_s( r )->('X') TO FIELD-SYMBOL(<g>).",
    // void types
    "n = CAST voided( d )->('A').",
    "n = voided=>get( )->('A').",
    "n = voided=>get( )-('A').",
    "n = voided=>get( )-('A')->*.",
    "wa = lcl=>getr( )->(voided=>name).",
    "wa = lcl=>gets( )-(voided=>name).",
    // parentheses that are no dynamic name
    "n = lcl=>geti( ) - ( 1 ).",
    "n = - ( n ).",
    "n = lcl=>gets( )-x - ( n ).",
  ];
  for (const statement of ok) {
    it("ok: " + statement, () => {
      expectParsed(HEAD + statement);
      const issues = runProgram(HEAD + statement, [], undefined, "^(?!VOIDED)");
      expect(issues.map(i => i.getMessage()).join()).to.equal("");
    });
  }

  const errors: {[statement: string]: string} = {
    // the name
    "wa = CAST ty_s( r )->(nope).": `"nope" not found`,
    "wa = lcl=>getr( )->(nope).": `"nope" not found`,
    "wa = lcl=>gets( )-(nope).": `"nope" not found`,
    "wa = lcl=>gets( )-(nm-nope).": `"nope" not found`,
    "wa = CAST ty_s( r )->(nm-c+1(2)).": "an offset or length is not possible",
    "wa = CAST ty_s( r )->(nm-c(2)).": "an offset or length is not possible",
    "wa = lcl=>getr( )->(s+1(2)).": "an offset or length is not possible",
    "wa = lcl=>gets( )-(s(2)).": "an offset or length is not possible",
    "n = lcl=>self( )->(n).": "cannot hold the name of a component",
    "n = NEW lcl( )->(n).": "cannot hold the name of a component",
    // no structure, no reference, or a reference to something without components
    "n = lcl=>geti( )-('A').": "only possible behind a structure",
    "n = lcl=>gett( )-('A').": "only possible behind a structure",
    "n = lcl=>getr( )-('A').": "only possible behind a structure",
    "n = lcl=>self( )-('A').": "only possible behind a structure",
    "n = CAST ty_s( r )-('A').": "only possible behind a structure",
    "n = CAST ty_s( r )->x-('A').": "only possible behind a structure",
    "n = lcl=>gets( )-x-('A').": "only possible behind a structure",
    "n = strlen( s )-('A').": "only possible behind a structure",
    "n = lcl=>geti( )->('A').": "only possible behind a reference",
    "n = lcl=>gets( )->('A').": "only possible behind a reference",
    "n = lcl=>gett( )->('A').": "only possible behind a reference",
    "n = lcl=>gets( )-in->('A').": "only possible behind a reference",
    "n = lcl=>getri( )->('A').": "only possible behind a reference",
    "n = lcl=>getrt( )->('A').": "only possible behind a reference",
    "n = lcl=>getrr( )->('X').": "only possible behind a reference",
    "n = CAST ty_rs( rr )->('X').": "only possible behind a reference",
    "n = CAST i( d )->('A').": "only possible behind a reference",
    "n = CAST tts( d )->('A').": "only possible behind a reference",
    "wa = NEW ty_s( )->('IN').": "NEW cannot be dereferenced directly",
  };
  for (const name of [...numbers, ...noNames]) {
    errors[`wa = CAST ty_s( r )->(${name}).`] = "cannot hold the name of a component";
    errors[`wa = lcl=>getr( )->(${name}).`] = "cannot hold the name of a component";
  }
  for (const name of noNames) {
    errors[`wa = lcl=>gets( )-(${name}).`] = "cannot hold the name of a component";
  }
  for (const [statement, message] of Object.entries(errors)) {
    it("error: " + statement, () => {
      expectParsed(HEAD + statement);
      const issues = runProgram(HEAD + statement);
      expect(issues.length).to.equal(1, issues.map(i => i.getMessage()).join());
      expect(issues[0].getMessage()).to.contain(message);
    });
  }

  const reads: {[statement: string]: string[]} = {
    "wa = CAST ty_s( r )->(s).": ["r", "s"],
    "wa = lcl=>getr( n )->(s).": ["n", "s"],
    "wa = lcl=>gets( )-(l->name).": ["l", "name"],
    "wa = lcl=>gets( )-(s)-(co).": ["s", "co"],
    "wa = lcl=>gets( )-(e).": ["e"],
  };
  for (const [statement, expected] of Object.entries(reads)) {
    it("read references: " + statement, () => {
      const reg = new Registry().addFile(new MemoryFile("zfoobar.prog.abap", HEAD + statement)).parse();
      const row = HEAD.split("\n").length;
      const spaghetti = new SyntaxLogic(reg, reg.getFirstObject() as ABAPObject).run().spaghetti;
      const found: string[] = [];
      const collect = (node: ISpaghettiScopeNode) => {
        for (const reference of node.getData().references) {
          if (reference.referenceType === ReferenceType.DataReadReference && reference.position.getStart().getRow() === row) {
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
