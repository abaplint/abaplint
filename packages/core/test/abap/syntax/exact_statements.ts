import {expect} from "chai";
import {runProgram} from "./_syntax_utils";

const declarations = `
TYPES x2t TYPE x LENGTH 2.
TYPES: BEGIN OF ty_s, f TYPE i, x TYPE x2t, END OF ty_s.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    DATA attr TYPE i.
    CLASS-DATA sattr TYPE i.
    CLASS-METHODS get RETURNING VALUE(r) TYPE i.
    CLASS-METHODS gets RETURNING VALUE(r) TYPE ty_s.
    METHODS inst RETURNING VALUE(r) TYPE i.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD get.
  ENDMETHOD.
  METHOD gets.
  ENDMETHOD.
  METHOD inst.
  ENDMETHOD.
ENDCLASS.
DATA i TYPE i.
DATA p TYPE p LENGTH 8 DECIMALS 2.
DATA p3 TYPE p LENGTH 3.
DATA df TYPE decfloat34.
DATA a TYPE f.
DATA x2 TYPE x LENGTH 2.
DATA x4 TYPE x LENGTH 4.
DATA xstr TYPE xstring.
DATA str TYPE string.
DATA c3 TYPE c LENGTH 3.
DATA c10 TYPE c LENGTH 10.
DATA c40 TYPE c LENGTH 40.
DATA n3 TYPE n LENGTH 3.
DATA n10 TYPE n LENGTH 10.
DATA d TYPE d.
DATA t TYPE t.
DATA u TYPE utclong.
DATA s TYPE ty_s.
DATA r TYPE REF TO i.
DATA lo TYPE REF TO lcl.
DATA exact TYPE i.
DATA tab TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
FIELD-SYMBOLS <c> TYPE c.
FIELD-SYMBOLS <n> TYPE n.
FIELD-SYMBOLS <x> TYPE x.
FIELD-SYMBOLS <p> TYPE p.
FIELD-SYMBOLS <xs> TYPE xsequence.
FIELD-SYMBOLS <num> TYPE numeric.
FIELD-SYMBOLS <simple> TYPE simple.
FIELD-SYMBOLS <any> TYPE any.
`;

function messages(code: string): string[] {
  return runProgram(declarations + code).map(i => i.getMessage());
}

function errors(text: string, snippets: string[]) {
  for (const code of snippets) {
    it(`error, ${code}`, () => {
      const found = messages(code);
      expect(found.length).to.equal(1);
      expect(found[0]).to.contain(text);
    });
  }
}

function valid(snippets: string[]) {
  for (const code of snippets) {
    it(`ok, ${code}`, () => {
      expect(messages(code)).to.deep.equal([]);
    });
  }
}

describe("syntax.ts, COMPUTE EXACT, always a lossless calculation", () => {
  errors("cannot be used in a lossless calculation", [
    "COMPUTE EXACT i = i DIV 2.",
    "COMPUTE EXACT i = i MOD 2.",
    "COMPUTE EXACT p = p ** 2.",
    "COMPUTE EXACT i = ( i DIV 1 ) * 2.",
    "COMPUTE EXACT p = sqrt( p ).",
    "COMPUTE EXACT i = strlen( str ).",
    "COMPUTE EXACT str = to_upper( str ).",
    "COMPUTE EXACT c10 = xsdbool( i = 1 ).",
    "COMPUTE EXACT i = abs( i DIV 2 ).",
    "COMPUTE EXACT i = lcl=>get( ).",
    "COMPUTE EXACT i = lcl=>get( ) + 1.",
    "COMPUTE EXACT i = lcl=>gets( )-f.",
    "COMPUTE EXACT i = NEW lcl( )->attr.",
    "COMPUTE EXACT i = CAST lcl( lo )->attr.",
    "COMPUTE EXACT i = CONV i( p ).",
    "COMPUTE EXACT i = EXACT #( i ).",
    "COMPUTE EXACT i = COND #( WHEN i = 1 THEN 2 ).",
    "COMPUTE EXACT i = tab[ 1 ].",
    "COMPUTE EXACT str = |a|.",
    "COMPUTE EXACT str = str && str.",
    "COMPUTE EXACT xstr = xstr BIT-AND xstr.",
    "COMPUTE EXACT xstr = BIT-NOT xstr.",
    "COMPUTE EXACT x2 = bit-set( 1 ).",
    "COMPUTE EXACT: i = i, i = i DIV 2.",
  ]);

  errors("type f cannot be used in a lossless calculation", [
    "COMPUTE EXACT i = a.",
    "COMPUTE EXACT i = a + 1.",
    "COMPUTE EXACT a = p.",
    "COMPUTE EXACT a = a.",
    "COMPUTE EXACT c10 = a.",
  ]);

  errors("type x cannot be used in a lossless calculation", [
    "COMPUTE EXACT x2 = i.",
    "COMPUTE EXACT x2 = x2.",
    "COMPUTE EXACT i = x2 + 1.",
    "COMPUTE EXACT c10 = x2.",
    "COMPUTE EXACT <any> = x2.",
    "COMPUTE EXACT i = <xs>.",
    "COMPUTE EXACT <x> = i.",
    "COMPUTE EXACT s-x = i.",
    "COMPUTE EXACT x4(2) = i.",
  ]);

  errors("it cannot be used in a calculation", [
    "COMPUTE EXACT u = u.",
    "COMPUTE EXACT str = u.",
    "COMPUTE EXACT u = c10.",
    "COMPUTE EXACT i = r.",
    "COMPUTE EXACT r = i.",
    "COMPUTE EXACT lo = lo.",
  ]);

  valid([
    "COMPUTE EXACT i = p.",
    "COMPUTE EXACT i = i + 1.",
    "COMPUTE EXACT p = p / 3.",
    "COMPUTE EXACT p = abs( p ).",
    "COMPUTE EXACT p = round( val = p dec = 1 ).",
    "COMPUTE EXACT i = nmax( val1 = i val2 = p ).",
    "COMPUTE EXACT i = ( i + 1 ) * - 2.",
    "COMPUTE EXACT i = '1' & '2'.",
    "COMPUTE EXACT str = TEXT-001.",
    "COMPUTE EXACT i = s-f.",
    "COMPUTE EXACT i = lo->attr.",
    "COMPUTE EXACT i = lcl=>sattr.",
    "COMPUTE EXACT i = r->*.",
    "COMPUTE EXACT i = c10+2(2).",
    "COMPUTE EXACT c10(2) = i.",
    "COMPUTE EXACT i = <any>.",
    "COMPUTE EXACT <num> = i.",
    // the pairs of a lossless assignment are not checked
    "COMPUTE EXACT d = c3.",
    "COMPUTE EXACT t = d.",
    "COMPUTE EXACT c3 = n10.",
    // xstring
    "COMPUTE EXACT xstr = xstr.",
    "COMPUTE EXACT xstr = i + 1.",
    // without EXACT
    "COMPUTE i = i DIV 2.",
    "COMPUTE x2 = i.",
    "COMPUTE exact = i DIV 2.",
  ]);
});

describe("syntax.ts, MOVE EXACT, a lossless assignment of a data object", () => {
  errors("cannot be converted losslessly", [
    "MOVE EXACT d TO t.",
    "MOVE EXACT i TO x2.",
    "MOVE EXACT x2 TO i.",
    "MOVE EXACT a TO x2.",
    "MOVE EXACT c3 TO d.",
    "MOVE EXACT 'abc' TO d.",
    "MOVE EXACT 'a' & 'b' TO d.",
    "MOVE EXACT c10+2(2) TO d.",
    "MOVE EXACT d TO c3.",
    "MOVE EXACT d TO p3.",
    "MOVE EXACT n3 TO d.",
    "MOVE EXACT n10 TO c3.",
    "MOVE EXACT x2 TO x4.",
    "MOVE EXACT u TO d.",
    "MOVE EXACT u TO c10.",
    "MOVE EXACT i TO u.",
    "MOVE EXACT s-f TO s-x.",
    "MOVE EXACT exact TO x2.",
    "MOVE EXACT: i TO i, d TO t.",
    // generic types
    "MOVE EXACT <x> TO i.",
    "MOVE EXACT <xs> TO i.",
    "MOVE EXACT <xs> TO d.",
    "MOVE EXACT <num> TO x2.",
    "MOVE EXACT x2 TO <p>.",
    "MOVE EXACT <n> TO u.",
    // the type of the substring is n
    "MOVE EXACT x2 TO d(4).",
  ]);

  errors("MOVE EXACT, the source must be a data object", [
    "MOVE EXACT lcl=>get( ) TO i.",
    "MOVE EXACT lo->inst( ) TO i.",
    "MOVE EXACT lcl=>gets( )-f TO i.",
    "MOVE EXACT NEW lcl( )->attr TO i.",
    "MOVE EXACT sqrt( p ) TO p.",
    "MOVE EXACT abs( i ) TO i.",
    "MOVE EXACT to_upper( str ) TO str.",
    "MOVE EXACT i + 1 TO i.",
    "MOVE EXACT ( i ) TO i.",
    "MOVE EXACT CONV i( p ) TO i.",
    "MOVE EXACT tab[ 1 ] TO i.",
    "MOVE EXACT |a| TO str.",
    "MOVE EXACT str && str TO str.",
  ]);

  valid([
    "MOVE EXACT p TO i.",
    "MOVE EXACT a TO i.",
    "MOVE EXACT c10 TO i.",
    "MOVE EXACT c10 TO d.",
    "MOVE EXACT c10 TO x2.",
    "MOVE EXACT c10 TO c3.",
    "MOVE EXACT d TO c10.",
    "MOVE EXACT d TO i.",
    "MOVE EXACT u TO str.",
    "MOVE EXACT u TO c40.",
    "MOVE EXACT x2 TO xstr.",
    "MOVE EXACT '20260101' TO d.",
    "MOVE EXACT TEXT-001 TO d.",
    "MOVE EXACT s TO s.",
    "MOVE EXACT tab TO tab.",
    "MOVE EXACT lo->attr TO i.",
    "MOVE EXACT lcl=>sattr TO i.",
    "MOVE EXACT r->* TO i.",
    // the length is not known
    "MOVE EXACT 'text'(001) TO d.",
    "MOVE EXACT <c> TO d.",
    "MOVE EXACT <c>(3) TO d.",
    "MOVE EXACT <n> TO d.",
    "MOVE EXACT <n> TO c3.",
    "MOVE EXACT <x> TO x2.",
    "MOVE EXACT d TO <c>.",
    "MOVE EXACT d TO <n>.",
    "MOVE EXACT d TO <p>.",
    "MOVE EXACT x2 TO <x>.",
    // generic types that can stand for a type that fits
    "MOVE EXACT <any> TO u.",
    "MOVE EXACT <simple> TO u.",
    "MOVE EXACT <c> TO u.",
    "MOVE EXACT u TO <any>.",
    "MOVE EXACT u TO <c>.",
    "MOVE EXACT <any> TO x2.",
    // a substring as the target
    "MOVE EXACT x2 TO x4(2).",
    "MOVE EXACT t TO d(6).",
    "MOVE EXACT d TO c10+2.",
    "MOVE EXACT u TO c40(30).",
    // without EXACT
    "MOVE d TO i.",
    "MOVE exact TO x2.",
    "MOVE lcl=>get( ) TO i.",
  ]);

  it("a source with an error of its own is reported once", () => {
    const found = messages("MOVE EXACT zzz( ) TO i.");
    expect(found.length).to.equal(1);
    expect(found[0]).to.not.contain("EXACT");
  });

  it("ok, a void source or target", () => {
    expect(messages("DATA v TYPE zcl_void=>ty.\nMOVE EXACT v TO u.\nMOVE EXACT u TO v.\nCOMPUTE EXACT v = i.")).to.deep.equal([]);
  });
});

describe("syntax.ts, EXACT, generic operands and literals with a text symbol", () => {
  valid([
    "d = EXACT #( <c> ).",
    "x2 = EXACT #( <x> ).",
    "u = EXACT #( <any> ).",
    "d = EXACT #( 'text'(001) ).",
  ]);
});
