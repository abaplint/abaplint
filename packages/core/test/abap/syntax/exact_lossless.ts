import {expect} from "chai";
import {runMulti} from "./_syntax_utils";

const dtel = (name: string, dataType: string, length: string) => `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_DTEL" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD04V>
    <ROLLNAME>${name}</ROLLNAME>
    <DDLANGUAGE>E</DDLANGUAGE>
    <DDTEXT>data element</DDTEXT>
    <DATATYPE>${dataType}</DATATYPE>
    <LENG>${length}</LENG>
   </DD04V>
  </asx:values>
 </asx:abap>
</abapGit>`;

/** b and s are DDIC types, INT1 and INT2 */
function runProgram(abap: string) {
  return runMulti([
    {filename: "zfoobar.prog.abap", contents: abap},
    {filename: "zint1.dtel.xml", contents: dtel("ZINT1", "INT1", "000003")},
    {filename: "zint2.dtel.xml", contents: dtel("ZINT2", "INT2", "000005")},
  ]);
}

const declarations = `
DATA c3 TYPE c LENGTH 3.
DATA c4 TYPE c LENGTH 4.
DATA c5 TYPE c LENGTH 5.
DATA c6 TYPE c LENGTH 6.
DATA c8 TYPE c LENGTH 8.
DATA c10 TYPE c LENGTH 10.
DATA c27 TYPE c LENGTH 27.
DATA d TYPE d.
DATA t TYPE t.
DATA x1 TYPE x LENGTH 1.
DATA x2 TYPE x LENGTH 2.
DATA n6 TYPE n LENGTH 6.
DATA n8 TYPE n LENGTH 8.
DATA n10 TYPE n LENGTH 10.
DATA i TYPE i.
DATA b TYPE zint1.
DATA s TYPE zint2.
DATA ts TYPE utclong.
DATA p TYPE p LENGTH 8 DECIMALS 2.
DATA p30 TYPE p LENGTH 3 DECIMALS 0.
DATA p31 TYPE p LENGTH 3 DECIMALS 1.
DATA p40 TYPE p LENGTH 4 DECIMALS 0.
DATA p41 TYPE p LENGTH 4 DECIMALS 1.
DATA a TYPE f.
DATA f TYPE f.
DATA df TYPE decfloat34.
DATA str TYPE string.
DATA xstr TYPE xstring.
`;

describe("syntax.ts, EXACT, lossless assignments and calculations", () => {
  const conversions = [
    "d = EXACT #( c3 ).",
    "t = EXACT #( c5 ).",
    "x2 = EXACT #( i ).",
    "i = EXACT #( x2 ).",
    "n10 = EXACT #( x2 ).",
    "x2 = EXACT #( n10 ).",
    "d = EXACT #( x2 ).",
    "x2 = EXACT #( t ).",
    "ts = EXACT #( x2 ).",
    "x2 = EXACT #( f ).",
    "x2 = EXACT #( df ).",
    "xstr = EXACT #( i ).",
    "i = EXACT #( xstr ).",
    "xstr = EXACT #( d ).",
    "b = EXACT #( d ).",
    "s = EXACT #( t ).",
    "t = EXACT #( d ).",
    "d = EXACT #( t ).",
    "d = EXACT #( n10 ).",
    "t = EXACT #( n8 ).",
    "i = EXACT #( ts ).",
    "d = EXACT #( ts ).",
    "ts = EXACT #( d ).",
    "ts = EXACT #( i ).",
    "n10 = EXACT #( ts ).",
    "c10 = EXACT #( ts ).",
    "c3 = EXACT #( n10 ).",
    "x2 = EXACT #( c3 ).",
    "x2 = EXACT #( x1 ).",
    "x1 = EXACT #( x2 ).",
    "c3 = EXACT #( x2 ).",
    "c4 = EXACT #( d ).",
    "c5 = EXACT #( t ).",
    "n10 = EXACT #( d ).",
    "n6 = EXACT #( d ).",
    "n8 = EXACT #( t ).",
    "p41 = EXACT #( d ).",
    "p31 = EXACT #( t ).",
    "x2 = EXACT #( 'AB' ).",
    "d = EXACT #( '2020' ).",
    "x2 = EXACT #( 1 ).",
  ];

  for (const code of conversions) {
    it(`error, ${code}`, () => {
      const issues = runProgram(declarations + code);
      expect(issues.length).to.equal(1);
      expect(issues[0].getMessage()).to.contain("cannot be converted losslessly");
    });
  }

  const operators = [
    "i = EXACT i( i DIV 2 ).",
    "i = EXACT i( i MOD 2 ).",
    "p = EXACT #( p ** 2 ).",
    "p = EXACT #( p + ( i DIV 2 ) ).",
    "i = 2 + EXACT i( i DIV 2 ).",
  ];

  for (const code of operators) {
    it(`error, ${code}`, () => {
      const issues = runProgram(declarations + code);
      expect(issues.length).to.equal(1);
      expect(issues[0].getMessage()).to.contain("cannot be used in a lossless calculation");
    });
  }

  const floats = [
    "f = EXACT f( a + a ).",
    "i = EXACT i( a + 1 ).",
    "f = EXACT #( i + 1 ).",
    "f = EXACT f( i + 1 ).",
    "i = EXACT #( - f ).",
  ];

  for (const code of floats) {
    it(`error, ${code}`, () => {
      const issues = runProgram(declarations + code);
      expect(issues.length).to.equal(1);
      expect(issues[0].getMessage()).to.contain("type f cannot be used in a lossless calculation");
    });
  }

  const valid = [
    "d = EXACT #( c10 ).",
    "d = EXACT #( c8 ).",
    "t = EXACT #( c6 ).",
    "c10 = EXACT #( d ).",
    "c3 = EXACT #( c10 ).",
    "d = EXACT #( str ).",
    "i = EXACT #( d ).",
    "i = EXACT #( t ).",
    "p = EXACT #( d ).",
    "p40 = EXACT #( d ).",
    "p30 = EXACT #( t ).",
    "d = EXACT #( n8 ).",
    "t = EXACT #( n6 ).",
    "n8 = EXACT #( d ).",
    "n6 = EXACT #( t ).",
    "c10 = EXACT #( n10 ).",
    "x2 = EXACT #( c4 ).",
    "x2 = EXACT #( x2 ).",
    "c4 = EXACT #( x2 ).",
    "xstr = EXACT #( x2 ).",
    "x2 = EXACT #( xstr ).",
    "c27 = EXACT #( ts ).",
    "str = EXACT #( ts ).",
    "ts = EXACT #( c27 ).",
    "ts = EXACT #( str ).",
    "i = EXACT #( i + 1 ).",
    "p = EXACT #( p * 2 + i / 3 ).",
    "i = EXACT #( f ).",
    "f = EXACT #( f ).",
    "i = EXACT #( n10 ).",
    "n10 = EXACT #( i ).",
    "i = EXACT #( c10 ).",
    "c10 = EXACT #( i ).",
    "p = EXACT #( abs( p ) ).",
    "str = EXACT #( c10 ).",
    "c10 = EXACT #( str ).",
    "x2 = EXACT #( str ).",
    "xstr = EXACT #( c10 ).",
    "x2 = EXACT #( 'ABCD' ).",
    "x2 = EXACT #( x2 BIT-AND x2 ).",
    "c3 = EXACT #( d + 1 ).",
    "DATA(y) = EXACT #( c3 ).",
  ];

  for (const code of valid) {
    it(`ok, ${code}`, () => {
      expect(runProgram(declarations + code).length).to.equal(0);
    });
  }
});

describe("syntax.ts, EXACT, operands and targets of a generic type or of unknown length", () => {
  const generic = `
FIELD-SYMBOLS <c> TYPE c.
FIELD-SYMBOLS <n> TYPE n.
FIELD-SYMBOLS <x> TYPE x.
FIELD-SYMBOLS <any> TYPE any.
FIELD-SYMBOLS <simple> TYPE simple.
DATA void TYPE zcl_void=>ty.
DATA x4 TYPE x LENGTH 4.
DATA len TYPE i VALUE 2.
`;

  const valid = [
    "d = EXACT #( <c> ).",
    "d = EXACT #( <c>(3) ).",
    "d = EXACT #( <n> ).",
    "x2 = EXACT #( <x> ).",
    "x2 = EXACT #( <c> ).",
    "ts = EXACT #( <c> ).",
    "ts = EXACT #( <any> ).",
    "ts = EXACT #( <simple> ).",
    "ts = EXACT #( void ).",
    "<any> = EXACT #( ts ).",
    "d = EXACT #( 'text'(001) ).",
    "x2 = EXACT #( x4(2) ).",
    "c3 = EXACT #( x4+2(1) ).",
    "x4(2) = EXACT #( x2 ).",
    "x4+1(1) = EXACT #( x1 ).",
    "d(6) = EXACT #( t ).",
    "x4+2 = EXACT #( x2 ).",
    "x4(len) = EXACT #( x2 ).",
    "x4+len(2) = EXACT #( x2 ).",
    "x2 = EXACT #( x4(len) ).",
    "d(6) = EXACT #( c3 ).",
    "d(len) = EXACT #( t ).",
    "t = EXACT #( d(6) ).",
    "<c> = EXACT #( d ).",
    "<c> = EXACT #( x2 ).",
    "<n> = EXACT #( d ).",
    "<n> = EXACT #( c3 ).",
    "<x> = EXACT #( x2 ).",
    "<x>(1) = EXACT #( x2 ).",
  ];

  for (const code of valid) {
    it(`ok, ${code}`, () => {
      expect(runProgram(declarations + generic + code).map(i => i.getMessage())).to.deep.equal([]);
    });
  }

  const errors = [
    "i = EXACT #( <x> ).",
    "x2 = EXACT #( <n> ).",
    "ts = EXACT #( <n> ).",
    "ts = EXACT #( <x> ).",
    "<x> = EXACT #( d ).",
    "<x> = EXACT #( i ).",
    "x4(2) = EXACT #( n6 ).",
    "c10(3) = EXACT #( n6 ).",
    "c10+len(3) = EXACT #( n6 ).",
    "x4(2) = EXACT #( x1 ).",
    "d(6) = EXACT #( x2 ).",
    "d(4) = EXACT #( t ).",
    "d(6) = EXACT #( ts ).",
    "n6(3) = EXACT #( d ).",
    "t(2) = EXACT #( x2 ).",
    "x2 = EXACT #( d(4) ).",
  ];

  for (const code of errors) {
    it(`error, ${code}`, () => {
      const issues = runProgram(declarations + generic + code);
      expect(issues.length).to.equal(1);
      expect(issues[0].getMessage()).to.contain("cannot be converted losslessly");
    });
  }
});
