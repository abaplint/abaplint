import {expect} from "chai";
import {runMulti, runProgram} from "./_syntax_utils";
import {MemoryFile} from "../../../src/files/memory_file";
import {Registry} from "../../../src/registry";
import {ABAPObject} from "../../../src/objects/_abap_object";
import {SyntaxLogic} from "../../../src/abap/5_syntax/syntax";
import {Position} from "../../../src/position";

const declarations = `
DATA i TYPE i.
DATA i8 TYPE int8.
DATA p TYPE p LENGTH 3 DECIMALS 2.
DATA f TYPE f.
DATA d16 TYPE decfloat16.
DATA d34 TYPE decfloat34.
DATA c TYPE c LENGTH 5.
DATA n TYPE n LENGTH 5.
DATA s TYPE string.
DATA d TYPE d.
DATA t TYPE t.
DATA x TYPE x LENGTH 4.
FIELD-SYMBOLS <any> TYPE any.
`;

function typeOf(code: string, name: string): string | undefined {
  const filename = "zfoobar.prog.abap";
  const reg = new Registry().addFile(new MemoryFile(filename, declarations + code)).parse();
  const obj = reg.getFirstObject() as ABAPObject;
  const scope = new SyntaxLogic(reg, obj).run().spaghetti.lookupPosition(new Position(1, 1), filename);
  return scope?.findVariable(name)?.getType().toABAP();
}

describe("syntax.ts, result type of a built-in function in the calculation type", () => {
  const packed = "p LENGTH 8 DECIMALS 0";

  const types: {code: string, type: string}[] = [
    {code: `ipow( base = i exp = 2 )`, type: "i"},
    {code: `ipow( base = d exp = 2 )`, type: "i"},
    {code: `ipow( base = x exp = 2 )`, type: "i"},
    {code: `ipow( base = i8 exp = 2 )`, type: "int8"},
    {code: `ipow( base = f exp = 2 )`, type: "f"},
    {code: `ipow( base = d16 exp = 2 )`, type: "decfloat16"},
    {code: `ipow( base = d34 exp = 2 )`, type: "decfloat34"},
    {code: `ipow( base = c exp = 2 )`, type: packed},
    {code: `ipow( base = 3000000000 exp = 2 )`, type: packed},
    {code: `ipow( base = <any> exp = 2 )`, type: "decfloat34"},
    // the exponent takes no part
    {code: `ipow( base = i exp = i8 )`, type: "i"},
    {code: `ipow( base = i exp = p )`, type: "i"},
    {code: `ipow( base = i exp = d16 )`, type: "i"},
    // inside a calculation
    {code: `ipow( base = i8 exp = 2 ) + 1`, type: "int8"},
    {code: `ipow( base = i exp = 2 ) + i8`, type: "int8"},
    {code: `1 + ipow( base = p exp = 2 )`, type: packed},
    {code: `ipow( base = i + p exp = 2 )`, type: packed},
    {code: `nmax( val1 = i val2 = i )`, type: "i"},
    {code: `nmax( val1 = d val2 = t )`, type: "i"},
    {code: `nmax( val1 = i val2 = i8 )`, type: "int8"},
    {code: `nmax( val1 = i val2 = i val3 = i8 )`, type: "int8"},
    {code: `nmax( val1 = c val2 = i )`, type: packed},
    {code: `nmin( val1 = i val2 = f )`, type: "f"},
    {code: `nmin( val1 = f val2 = d16 )`, type: "decfloat16"},
    {code: `nmax( val1 = d16 val2 = d34 )`, type: "decfloat34"},
    {code: `nmax( val1 = <any> val2 = i )`, type: "decfloat34"},
    {code: `nmax( val1 = i val2 = i ) + i8`, type: "int8"},
    {code: `abs( i )`, type: "i"},
    {code: `abs( p )`, type: packed},
    {code: `sign( p )`, type: packed},
    {code: `ipow( base = p exp = 2 )`, type: packed},
    {code: `nmax( val1 = p val2 = i )`, type: packed},
    {code: `abs( p * 2 )`, type: packed},
    {code: `abs( x )`, type: "i"},
    {code: `abs( i8 )`, type: "int8"},
    {code: `sign( f )`, type: "f"},
    {code: `ceil( d16 )`, type: "decfloat16"},
    {code: `floor( d34 )`, type: "decfloat34"},
    {code: `abs( c )`, type: packed},
    {code: `trunc( n )`, type: packed},
    {code: `frac( s )`, type: packed},
    {code: `abs( <any> )`, type: "decfloat34"},
  ];

  for (const t of types) {
    it(`DATA(y) = ${t.code} is ${t.type}`, () => {
      const code = `DATA(y) = ${t.code}.`;
      expect(runProgram(declarations + code).map(issue => issue.getMessage())).to.deep.equal([]);
      expect(typeOf(code, "y")).to.equal(t.type);
    });
  }

  it("DATA(y) = of a method with the name of a function keeps its type", () => {
    const code = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    TYPES ty TYPE p LENGTH 3 DECIMALS 2.
    CLASS-METHODS abs IMPORTING v TYPE i RETURNING VALUE(r) TYPE ty.
    CLASS-METHODS run.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD abs.
  ENDMETHOD.
  METHOD run.
    DATA(y) = abs( 1 ).
    DATA foo TYPE ty.
    foo = y.
  ENDMETHOD.
ENDCLASS.`;
    expect(runProgram(code).map(issue => issue.getMessage())).to.deep.equal([]);
  });

  it("DATA(y) = abs( ) of a dictionary floating point type is f", () => {
    const dtel = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_DTEL" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD04V>
    <ROLLNAME>ZFLTP</ROLLNAME>
    <DATATYPE>FLTP</DATATYPE>
    <LENG>000016</LENG>
    <DECIMALS>000016</DECIMALS>
   </DD04V>
  </asx:values>
 </asx:abap>
</abapGit>`;
    const issues = runMulti([
      {filename: "zfltp.dtel.xml", contents: dtel},
      {filename: "zfoo.prog.abap", contents: `DATA fl TYPE zfltp.
DATA(y) = abs( fl ).
DATA f TYPE f.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS m CHANGING v TYPE f.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD m.
  ENDMETHOD.
ENDCLASS.
START-OF-SELECTION.
  lcl=>m( CHANGING v = y ).`},
    ]);
    expect(issues.map(issue => issue.getMessage())).to.deep.equal([]);
  });

  const valid = [
    `i = ipow( base = p exp = 2 ).`,
    `d = nmax( val1 = d val2 = d ).`,
    `c = nmax( val1 = i val2 = p ).`,
    `s = nmax( val1 = i val2 = p ).`,
    `i = nmin( val1 = f val2 = d34 ).`,
    `x = abs( x ).`,
    `IF nmax( val1 = p val2 = i ) = i. ENDIF.`,
    `DO ipow( base = p exp = 2 ) TIMES. ENDDO.`,
    `s = substring( val = s off = nmin( val1 = p val2 = i ) ).`,
    `s = repeat( val = s occ = abs( d34 ) ).`,
    `s = |{ nmax( val1 = p val2 = i ) }|.`,
    `
DATA tab TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
READ TABLE tab INDEX nmax( val1 = i val2 = p ) INTO i.
i = tab[ nmax( val1 = i val2 = p ) ].`,
    `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS int IMPORTING v TYPE i.
    CLASS-METHODS str IMPORTING v TYPE string.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD int.
  ENDMETHOD.
  METHOD str.
  ENDMETHOD.
ENDCLASS.
FORM foo.
  lcl=>int( ipow( base = p exp = 2 ) ).
  lcl=>int( v = nmax( val1 = i val2 = d34 ) ).
  lcl=>int( abs( c ) ).
ENDFORM.`,
  ];

  for (const code of valid) {
    it(`${code} is valid`, () => {
      expect(runProgram(declarations + code).map(issue => issue.getMessage())).to.deep.equal([]);
    });
  }
});
