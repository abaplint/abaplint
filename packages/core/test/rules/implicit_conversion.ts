import {expect} from "chai";
import {MemoryFile, Registry, Config, Version} from "../../src";
import {ImplicitConversion, ImplicitConversionConf} from "../../src/rules";
import {testRule, testRuleFixAll} from "./_utils";

const source = (body: string) => `INTERFACE lif.
  DATA attr TYPE i.
ENDINTERFACE.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    TYPES: BEGIN OF ty_sub,
             s TYPE string,
           END OF ty_sub.
    TYPES: BEGIN OF ty_row,
             i   TYPE i,
             c   TYPE c LENGTH 3,
             p   TYPE p LENGTH 8 DECIMALS 2,
             sub TYPE ty_sub,
           END OF ty_row.
    TYPES ty_tab TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY.
    TYPES: BEGIN OF ENUM ty_enum,
             one,
             two,
           END OF ENUM ty_enum.
    CONSTANTS const TYPE i VALUE 1.
    CLASS-DATA stat TYPE i.
    DATA attr TYPE i.
    METHODS get RETURNING VALUE(ret) TYPE string.
    METHODS run IMPORTING par TYPE string genc TYPE c gen TYPE clike.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD get.
  ENDMETHOD.
  METHOD run.
    DATA i TYPE i.
    DATA i8 TYPE int8.
    DATA c1 TYPE c LENGTH 1.
    DATA c3 TYPE c LENGTH 3.
    DATA c30 TYPE c LENGTH 30.
    DATA n5 TYPE n LENGTH 5.
    DATA n8 TYPE n LENGTH 8.
    DATA p0 TYPE p LENGTH 3 DECIMALS 0.
    DATA p2 TYPE p LENGTH 8 DECIMALS 2.
    DATA p3 TYPE p LENGTH 8 DECIMALS 3.
    DATA s TYPE string.
    DATA d TYPE d.
    DATA t TYPE t.
    DATA f TYPE f.
    DATA d16 TYPE decfloat16.
    DATA d34 TYPE decfloat34.
    DATA x2 TYPE x LENGTH 2.
    DATA xs TYPE xstring.
    DATA u TYPE utclong.
    DATA row TYPE ty_row.
    DATA tab TYPE ty_tab.
    DATA enum TYPE ty_enum.
    DATA ref TYPE REF TO i.
    DATA obj TYPE REF TO lcl.
    DATA other TYPE REF TO object.
    FIELD-SYMBOLS <c> TYPE c.
    FIELD-SYMBOLS <any> TYPE any.
    FIELD-SYMBOLS <i> TYPE i.
${body}
  ENDMETHOD.
ENDCLASS.`;

const off = {assignments: false, valueComponents: false, parameters: false, comparisons: false, calculations: false, allowLossless: false};
const all: ImplicitConversionConf = {...off, assignments: true, valueComponents: true};

// input and output are the body of a method
const fixes: {input: string, output: string, cnt: number}[] = [
  {input: "i = p2.", output: "i = CONV #( p2 ).", cnt: 1},
  {input: "c3 = s.", output: "c3 = CONV #( s ).", cnt: 1},
  {input: "c30 = c3.", output: "c30 = CONV #( c3 ).", cnt: 1},
  {input: "i8 = i.", output: "i8 = CONV #( i ).", cnt: 1},
  {input: "p3 = p2.", output: "p3 = CONV #( p2 ).", cnt: 1},
  {input: "n5 = i.", output: "n5 = CONV #( i ).", cnt: 1},
  {input: "d = s.", output: "d = CONV #( s ).", cnt: 1},
  {input: "s = t.", output: "s = CONV #( t ).", cnt: 1},
  {input: "f = d34.", output: "f = CONV #( d34 ).", cnt: 1},
  {input: "x2 = xs.", output: "x2 = CONV #( xs ).", cnt: 1},
  {input: "s = u.", output: "s = CONV #( u ).", cnt: 1},
  {input: "c3 = sy-datum.", output: "c3 = CONV #( sy-datum ).", cnt: 1},
  {input: "s = sy-tabix.", output: "s = CONV #( sy-tabix ).", cnt: 1},
  {input: "i = par.", output: "i = CONV #( par ).", cnt: 1},
  // attributes, components, references, rows and field symbols
  {input: "stat = s.", output: "stat = CONV #( s ).", cnt: 1},
  {input: "lcl=>stat = s.", output: "lcl=>stat = CONV #( s ).", cnt: 1},
  {input: "s = lcl=>const.", output: "s = CONV #( lcl=>const ).", cnt: 1},
  {input: "me->attr = s.", output: "me->attr = CONV #( s ).", cnt: 1},
  {input: "s = obj->attr.", output: "s = CONV #( obj->attr ).", cnt: 1},
  {input: "row-p = row-i.", output: "row-p = CONV #( row-i ).", cnt: 1},
  {input: "row-sub-s = row-i.", output: "row-sub-s = CONV #( row-i ).", cnt: 1},
  {input: "s = ref->*.", output: "s = CONV #( ref->* ).", cnt: 1},
  {input: "ref->* = s.", output: "ref->* = CONV #( s ).", cnt: 1},
  {input: "tab[ 1 ]-i = s.", output: "tab[ 1 ]-i = CONV #( s ).", cnt: 1},
  {input: "<i> = s.", output: "<i> = CONV #( s ).", cnt: 1},
  // literals that do not fit
  {input: "c3 = 'abcd'.", output: "c3 = CONV #( 'abcd' ).", cnt: 1},
  {input: "i = '1.5'.", output: "i = CONV #( '1.5' ).", cnt: 1},
  {input: "i = ''.", output: "i = CONV #( '' ).", cnt: 1},
  {input: "i = 3000000000.", output: "i = CONV #( 3000000000 ).", cnt: 1},
  {input: "p2 = '1.505'.", output: "p2 = CONV #( '1.505' ).", cnt: 1},
  {input: "s = 1.", output: "s = CONV #( 1 ).", cnt: 1},
  {input: "c3 = -1.", output: "c3 = CONV #( -1 ).", cnt: 1},
  {input: "s = ' '.", output: "s = CONV #( ' ' ).", cnt: 1},
  {input: "d = ''.", output: "d = CONV #( '' ).", cnt: 1},
  {input: "n5 = '123456'.", output: "n5 = CONV #( '123456' ).", cnt: 1},
  {input: "n5 = 'abc'.", output: "n5 = CONV #( 'abc' ).", cnt: 1},
  {input: "x2 = 'F'.", output: "x2 = CONV #( 'F' ).", cnt: 1},
  // chains
  {input: "i = c3 = s.", output: "i = c3 = CONV #( s ).", cnt: 2},
  {input: "s = c3 = c3.", output: "s = c3 = c3.", cnt: 1},
  {input: "i = i = s.", output: "i = i = CONV #( s ).", cnt: 1},
  // MOVE does not take a CONV
  {input: "MOVE s TO i.", output: "MOVE s TO i.", cnt: 1},
  // VALUE
  {input: "row = VALUE #( i = s c = 'abc' ).", output: "row = VALUE #( i = CONV #( s ) c = 'abc' ).", cnt: 1},
  {input: "row = VALUE #( i = s c = s p = 1 ).", output: "row = VALUE #( i = CONV #( s ) c = CONV #( s ) p = 1 ).", cnt: 2},
  {input: "row = VALUE ty_row( c = 'abcd' ).", output: "row = VALUE ty_row( c = CONV #( 'abcd' ) ).", cnt: 1},
  {input: "DATA(foo) = VALUE lcl=>ty_row( i = s ).", output: "DATA(foo) = VALUE lcl=>ty_row( i = CONV #( s ) ).", cnt: 1},
  {input: "row = VALUE #( sub-s = i ).", output: "row = VALUE #( sub-s = CONV #( i ) ).", cnt: 1},
  {input: "row = VALUE #( sub = VALUE #( s = i ) ).", output: "row = VALUE #( sub = VALUE #( s = CONV #( i ) ) ).", cnt: 1},
  {input: "tab = VALUE #( ( i = s ) ( i = 1 ) ( c = i ) ).", output: "tab = VALUE #( ( i = CONV #( s ) ) ( i = 1 ) ( c = CONV #( i ) ) ).", cnt: 2},
  {input: "tab = VALUE #( c = i ( i = 1 ) ( i = 2 ) ).", output: "tab = VALUE #( c = CONV #( i ) ( i = 1 ) ( i = 2 ) ).", cnt: 1},
  {input: "tab = VALUE ty_tab( FOR w IN tab ( i = w-p ) ).", output: "tab = VALUE ty_tab( FOR w IN tab ( i = CONV #( w-p ) ) ).", cnt: 1},
  {input: "tab = VALUE #( LET l = s IN ( i = l ) ).", output: "tab = VALUE #( LET l = s IN ( i = CONV #( l ) ) ).", cnt: 1},
  {input: "APPEND VALUE #( i = s ) TO tab.", output: "APPEND VALUE #( i = CONV #( s ) ) TO tab.", cnt: 1},
];

const none = [
  // the same type
  "i = i.",
  "i = sy-tabix.",
  "c3 = row-c.",
  "p2 = row-p.",
  "d = sy-datum.",
  "attr = stat.",
  // explicit
  "i = CONV #( s ).",
  "i = EXACT #( s ).",
  "i = CONV i( s ).",
  "row = VALUE #( i = CONV #( s ) ).",
  // literals that fit
  "i = 1.",
  "i = -1.",
  "i = '10'.",
  "i = '-10'.",
  "i8 = 3000000000.",
  "p2 = 1.",
  "p2 = '1.50'.",
  "p2 = '-1.5'.",
  "p2 = '1.500'.",
  "f = '1.5'.",
  "d16 = '1.5'.",
  "d34 = 1.",
  "c3 = 'abc'.",
  "c3 = 'a'.",
  "c3 = ''.",
  "c3 = `abc`.",
  "s = 'abc'.",
  "s = ''.",
  "s = `abc `.",
  "n5 = 1.",
  "n5 = '00001'.",
  "d = '20260101'.",
  "t = '120000'.",
  "x2 = 'FF00'.",
  "xs = 'FF'.",
  "u = '2026-01-01 00:00:00'.",
  // abap_bool
  "c1 = abap_true.",
  "c3 = abap_true.",
  "s = abap_false.",
  // generic, field symbols without a length
  "i = <c>.",
  "<c> = s.",
  "<any> = s.",
  "i = <any>.",
  "i = genc.",
  "i = gen.",
  // substrings
  "i = c30(2).",
  "c30+2(2) = s.",
  // calls and expressions
  "c3 = get( ).",
  "c3 = me->get( ).",
  "c3 = to_upper( s ).",
  "c3 = |a{ i }|.",
  "c3 = s && s.",
  "i = p2 + 1.",
  "i = - p2.",
  "s = tab[ 1 ]-i.",
  "row = VALUE #( c = get( ) ).",
  // no elementary types
  "other = obj.",
  "row = row.",
  "tab = tab.",
  "enum = one.",
  "row-sub = VALUE #( ).",
  // inline and calculation assignments
  "DATA(foo) = s.",
  "i += p2.",
  "s &&= c3.",
  // the components of a structure in a method call
  "tab = VALUE #( ( LINES OF tab ) ).",
];

testRule([
  {abap: "parser error.", cnt: 0},
  {abap: "DATA i TYPE i.\nDATA s TYPE string.\ni = s.", cnt: 1},
  {abap: "DATA i TYPE i.\nDATA v TYPE zvoided.\ni = v.\nv = i.", cnt: 0},
  {abap: "DATA i TYPE i.\ni = `1.5`.\ni = not_found.", cnt: 0}, // syntax error
  {abap: "DEFINE _set.\n  &1 = &2.\nEND-OF-DEFINITION.\nDATA i TYPE i.\nDATA s TYPE string.\n_set i s.", cnt: 0},
  ...fixes.map(f => ({abap: source(f.input), cnt: f.cnt, fix: f.output.split("CONV").length - 1 === f.cnt ? true : undefined})),
  ...none.map(abap => ({abap: source(abap), cnt: 0})),
], ImplicitConversion, all);

const mixed = source("i = s.\nrow = VALUE #( i = s ).");
testRule([{abap: mixed, cnt: 0}], ImplicitConversion, undefined, "implicit_conversion, off by default");
testRule([{abap: mixed, cnt: 1}], ImplicitConversion, {assignments: true}, "implicit_conversion, assignments only");
testRule([{abap: mixed, cnt: 1}], ImplicitConversion, {valueComponents: true}, "implicit_conversion, valueComponents only");

const lossless = [
  "c30 = c3.", "s = c3.", "i8 = i.", "p2 = i.", "d34 = i.", "d16 = i.", "f = i.", "p2 = p0.", "d34 = p2.", "d16 = p2.", "i = p0.",
  "d34 = d16.", "s = n5.", "c30 = n5.", "n8 = n5.", "s = d.", "n8 = d.", "c30 = t.", "xs = x2.", "s = x2.", "s = xs.", "s = u.", "c30 = u.",
  "row = VALUE #( p = i ).",
];
const lossy = [
  "c3 = c30.", "c30 = s.", "i = i8.", "f = i8.", "p0 = i.", "p3 = p2.", "p2 = p3.", "i = p2.", "i = f.", "d34 = f.", "d16 = d34.",
  "c3 = n5.", "n5 = n8.", "i = n5.", "n5 = d.", "c3 = d.", "d = n8.", "d = i.", "x2 = xs.", "i = x2.", "c3 = x2.", "c3 = u.", "s = i.", "c30 = i.",
  "row = VALUE #( i = s ).", "c3 = 'abcd'.",
];
testRule([
  ...lossless.map(abap => ({abap: source(abap), cnt: 0})),
  ...lossy.map(abap => ({abap: source(abap), cnt: 1})),
], ImplicitConversion, {...all, allowLossless: true}, "implicit_conversion, allowLossless");
testRule(lossless.map(abap => ({abap: source(abap), cnt: 1})), ImplicitConversion, all, "implicit_conversion, lossless reported by default");

function buildRule(): ImplicitConversion {
  const rule = new ImplicitConversion();
  rule.setConfig(all);
  return rule;
}

describe("implicit_conversion, fixes", () => {
  for (const f of fixes.filter(fix => fix.input !== fix.output)) {
    it(f.input, () => {
      testRuleFixAll(source(f.input), source(f.output), buildRule());
    });
  }
});

describe("implicit_conversion, messages and releases", () => {
  const abap = `DATA i TYPE i.
DATA c TYPE c LENGTH 3.
DATA p TYPE p LENGTH 8 DECIMALS 2.
i = p.
c = 'abcd'.`;

  function run(config: Config): string[] {
    const reg = new Registry(config).addFile(new MemoryFile("zfoo.prog.abap", abap)).parse();
    return buildRule().initialize(reg).run(reg.getFirstObject()!)
      .map(i => i.getStart().getRow() + "," + i.getStart().getCol() + ": " + i.getMessage());
  }

  it("messages and positions", () => {
    expect(run(Config.getDefault())).to.deep.equal([
      `4,5: Implicit conversion from "p LENGTH 8 DECIMALS 2" to "i", use CONV or EXACT`,
      `5,5: Implicit conversion from "c LENGTH 4" to "c LENGTH 3", use CONV or EXACT`,
    ]);
  });

  it("nothing for releases without CONV and EXACT", () => {
    expect(run(Config.getDefault(Version.v702))).to.deep.equal([]);
  });
});

const calls = (body: string) => `CLASS cx_root DEFINITION ABSTRACT.
ENDCLASS.
CLASS cx_root IMPLEMENTATION.
ENDCLASS.
CLASS cx_static_check DEFINITION ABSTRACT INHERITING FROM cx_root.
ENDCLASS.
CLASS cx_static_check IMPLEMENTATION.
ENDCLASS.
CLASS lcx DEFINITION INHERITING FROM cx_static_check.
  PUBLIC SECTION.
    TYPES ty_c3 TYPE c LENGTH 3.
    METHODS constructor IMPORTING text TYPE ty_c3.
ENDCLASS.
CLASS lcx IMPLEMENTATION.
  METHOD constructor.
    super->constructor( ).
  ENDMETHOD.
ENDCLASS.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    TYPES ty_c3 TYPE c LENGTH 3.
    TYPES ty_p2 TYPE p LENGTH 8 DECIMALS 2.
    TYPES ty_p3 TYPE p LENGTH 8 DECIMALS 3.
    METHODS constructor IMPORTING int TYPE i OPTIONAL.
    CLASS-METHODS mi IMPORTING par TYPE i RETURNING VALUE(ret) TYPE i.
    CLASS-METHODS mp IMPORTING par TYPE ty_p2 opt TYPE i OPTIONAL PREFERRED PARAMETER par.
    CLASS-METHODS ms IMPORTING par TYPE string.
    CLASS-METHODS mc IMPORTING par TYPE ty_c3.
    CLASS-METHODS mgen IMPORTING par TYPE csequence.
    CLASS-METHODS mgenc IMPORTING par TYPE c.
    CLASS-METHODS many IMPORTING par TYPE any.
    CLASS-METHODS gi RETURNING VALUE(ret) TYPE i.
    CLASS-METHODS gp RETURNING VALUE(ret) TYPE ty_p3.
    CLASS-METHODS gc RETURNING VALUE(ret) TYPE ty_c3.
    CLASS-METHODS gs RETURNING VALUE(ret) TYPE string.
    CLASS-METHODS run RAISING lcx.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD constructor.
  ENDMETHOD.
  METHOD mi.
  ENDMETHOD.
  METHOD mp.
  ENDMETHOD.
  METHOD ms.
  ENDMETHOD.
  METHOD mc.
  ENDMETHOD.
  METHOD mgen.
  ENDMETHOD.
  METHOD mgenc.
  ENDMETHOD.
  METHOD many.
  ENDMETHOD.
  METHOD gi.
  ENDMETHOD.
  METHOD gp.
  ENDMETHOD.
  METHOD gc.
  ENDMETHOD.
  METHOD gs.
  ENDMETHOD.
  METHOD run.
    DATA i TYPE i.
    DATA s TYPE string.
    DATA p2 TYPE ty_p2.
    DATA d TYPE d.
    DATA obj TYPE REF TO lcl.
${body}
  ENDMETHOD.
ENDCLASS.`;

const parameterFixes: {input: string, output: string}[] = [
  {input: "mi( gp( ) ).", output: "mi( CONV #( gp( ) ) )."},
  {input: "lcl=>mi( lcl=>gp( ) ).", output: "lcl=>mi( CONV #( lcl=>gp( ) ) )."},
  {input: "mi( p2 + 1 ).", output: "mi( CONV #( p2 + 1 ) )."},
  {input: "mi( ( p2 + 1 ) * p2 ).", output: "mi( CONV #( ( p2 + 1 ) * p2 ) )."},
  {input: "mi( - gp( ) ).", output: "mi( CONV #( - gp( ) ) )."},
  {input: "mp( gi( ) ).", output: "mp( CONV #( gi( ) ) )."},
  {input: "mp( gp( ) ).", output: "mp( CONV #( gp( ) ) )."},
  {input: "mp( i + 1 ).", output: "mp( CONV #( i + 1 ) )."},
  {input: "mp( strlen( s ) ).", output: "mp( CONV #( strlen( s ) ) )."},
  {input: "mp( par = p2 opt = gp( ) ).", output: "mp( par = p2 opt = CONV #( gp( ) ) )."},
  {input: "mc( |abcd| ).", output: "mc( CONV #( |abcd| ) )."},
  {input: "mc( s && s ).", output: "mc( CONV #( s && s ) )."},
  {input: "mc( to_upper( s ) ).", output: "mc( CONV #( to_upper( s ) ) )."},
  {input: "ms( d + 1 ).", output: "ms( CONV #( d + 1 ) )."},
  {input: "mc( cmax( val1 = s val2 = s ) ).", output: "mc( CONV #( cmax( val1 = s val2 = s ) ) )."},
  {input: "ms( gc( ) ).", output: "ms( CONV #( gc( ) ) )."},
  {input: "mi( EXPORTING par = gp( ) ).", output: "mi( EXPORTING par = CONV #( gp( ) ) )."},
  {input: "i = mi( par = gp( ) ).", output: "i = mi( par = CONV #( gp( ) ) )."},
  {input: "CALL METHOD mi EXPORTING par = gp( ).", output: "CALL METHOD mi EXPORTING par = CONV #( gp( ) )."},
  {input: "CALL METHOD lcl=>mi( gp( ) ).", output: "CALL METHOD lcl=>mi( CONV #( gp( ) ) )."},
  {input: "obj = NEW #( gp( ) ).", output: "obj = NEW #( CONV #( gp( ) ) )."},
  {input: "obj = NEW lcl( int = gp( ) ).", output: "obj = NEW lcl( int = CONV #( gp( ) ) )."},
  {input: "CREATE OBJECT obj EXPORTING int = gp( ).", output: "CREATE OBJECT obj EXPORTING int = CONV #( gp( ) )."},
  {input: "RAISE EXCEPTION TYPE lcx EXPORTING text = |{ i }|.", output: "RAISE EXCEPTION TYPE lcx EXPORTING text = CONV #( |{ i }| )."},
  {input: "mi( mi( gp( ) ) ).", output: "mi( mi( CONV #( gp( ) ) ) )."},
];

const parameterNone = [
  "mi( i ).", "mi( gi( ) ).", "mi( i + 1 ).", "mi( 1 ).", "mi( strlen( s ) ).", "mi( d - d ).", "mi( d + 1 ).", "mi( d + i ).",
  "mi( CONV #( gp( ) ) ).", "mi( EXACT #( s ) ).",
  "mp( p2 ).", "mp( p2 + 1 ).", "mp( '1.50' ).", "mp( 1 ).",
  "ms( |abc| ).", "ms( s && s ).", "ms( gs( ) ).", "ms( `abc` ).", "mc( 'abc' ).", "mc( gc( ) ).",
  // generic
  "mgen( |abc| ).", "mgen( gc( ) ).", "mgenc( gc( ) ).", "many( i + 1 ).", "many( gp( ) ).",
  // the type of the result is not known
  "mp( i ** 2 ).", "mi( gi( ) + zcl_void=>get( ) ).",
  "zcl_void=>run( gp( ) ).",
  "obj = NEW #( ).",
  "i = p2.", "IF i = p2. ENDIF.", "i = i + p2.",
];

const onlyParameters: ImplicitConversionConf = {...off, parameters: true};
testRule([
  ...parameterFixes.map(f => ({abap: calls(f.input), cnt: 1, fix: true})),
  ...parameterNone.map(abap => ({abap: calls(abap), cnt: 0})),
], ImplicitConversion, onlyParameters, "implicit_conversion, parameters");
testRule([
  {abap: calls("mp( i + 1 )."), cnt: 0},
  {abap: calls("ms( gc( ) )."), cnt: 0},
  {abap: calls("mi( gp( ) )."), cnt: 1},
  {abap: calls("mc( |abcd| )."), cnt: 1},
], ImplicitConversion, {...onlyParameters, allowLossless: true}, "implicit_conversion, parameters with allowLossless");

const comparisons: [string, number][] = [
  // different types
  ["IF i = s. ENDIF.", 1],
  ["IF s EQ i. ENDIF.", 1],
  ["IF NOT i <> p2. ENDIF.", 1],
  ["IF i8 > i. ENDIF.", 1],
  ["IF p2 <= p3. ENDIF.", 1],
  ["IF c3 = c30. ENDIF.", 1],
  ["IF d = s OR i = 1. ENDIF.", 1],
  ["IF d = s AND ( i = s OR t = c3 ). ENDIF.", 3],
  ["IF i = 1. ELSEIF i = s. ENDIF.", 1],
  ["IF i BETWEEN p2 AND 10. ENDIF.", 1],
  ["IF i NOT BETWEEN p2 AND s. ENDIF.", 2],
  ["IF get( ) = i. ENDIF.", 1],
  ["IF strlen( s ) > p2. ENDIF.", 1],
  ["IF |{ i }| = c3. ENDIF.", 1],
  ["IF p2 + 1 > i. ENDIF.", 1],
  ["IF CONV string( i ) = c3. ENDIF.", 1],
  ["IF row-i = row-p. ENDIF.", 1],
  ["IF sy-datum = c30. ENDIF.", 1],
  ["WHILE i < p2. ENDWHILE.", 1],
  ["CHECK i = s.", 1],
  ["ASSERT i = s.", 1],
  ["c1 = xsdbool( i = s ).", 1],
  ["i = COND #( WHEN i = s THEN 1 ELSE 2 ).", 1],
  ["CASE i. WHEN 1 OR s. WHEN p2. ENDCASE.", 2],
  ["CASE i. WHEN 1. CASE s. WHEN i. WHEN `a`. ENDCASE. WHEN 2. WHEN s. ENDCASE.", 2],
  ["i = SWITCH #( i WHEN 1 THEN 2 WHEN 'a' OR '1.5' THEN 3 ELSE 4 ).", 2],
  // literals that do not fit
  ["IF c3 = 'abcd'. ENDIF.", 1],
  ["IF 'abcd' = c3. ENDIF.", 1],
  ["IF i = '1.5'. ENDIF.", 1],
  ["IF s = 1. ENDIF.", 1],
  ["IF d = 0. ENDIF.", 1],
  ["IF d + 1 > + s. ENDIF.", 1],
  ["IF d + 1 > + t. ENDIF.", 1],
  ["IF d - sy-datum > + d. ENDIF.", 1],
  // the same type
  ["IF i = i. ENDIF.", 0],
  ["IF i = CONV i( s ). ENDIF.", 0],
  ["IF EXACT i( s ) = i. ENDIF.", 0],
  ["IF i = 1 AND i = '10' AND -1 < i. ENDIF.", 0],
  ["IF c3 = 'abc' OR c3 = '' OR s = `abc`. ENDIF.", 0],
  ["IF get( ) = s. ENDIF.", 0],
  ["IF sy-datum + 30 > + d OR + d < sy-datum + i OR d + 1 = sy-datum - 1. ENDIF.", 0],
  ["IF d - sy-datum > 30 OR i < d - sy-datum. ENDIF.", 0],
  ["IF p2 * 2 > p2 OR p2 * 2 > 10 OR p2 * 2 > '10.25'. ENDIF.", 0],
  ["IF i BETWEEN 1 AND 10. ENDIF.", 0],
  ["IF 1 = 1. ENDIF.", 0],
  ["IF s = |abc|. ENDIF.", 0],
  ["CASE i. WHEN 1 OR 2. WHEN CONV #( s ). WHEN OTHERS. ENDCASE.", 0],
  ["i = SWITCH #( i WHEN 1 THEN 2 ELSE 3 ).", 0],
  // not checked
  ["IF c1 = abap_true OR s = abap_false. ENDIF.", 0],
  ["IF s CS c3 OR s CO 'abc' OR c30 CP s. ENDIF.", 0],
  ["IF i IS INITIAL. ENDIF.", 0],
  ["IF i IN VALUE lcl=>ty_range( ). ENDIF.", 0],
  ["IF <any> = i OR <c> = s OR gen = s. ENDIF.", 0],
  ["IF c30(2) = s. ENDIF.", 0],
  ["IF obj = other OR row = row OR tab = tab OR enum = one. ENDIF.", 0],
  ["i = s.", 0],
  ["i = i + p2.", 0],
];

const calculations: [string, number][] = [
  // different types
  ["i = i + p2.", 1],
  ["i = i + i8.", 1],
  ["p2 = p2 + p3.", 1],
  ["i = i + p2 + f + s.", 1],
  ["i = i * ( p2 + 1 ).", 1],
  ["i = ( i + 1 ) * ( i - p2 ).", 1],
  ["i = i + c3.", 1],
  ["i = i + n5.", 1],
  ["i = s + 1.", 1],
  ["i = i + '1.5'.", 1],
  ["i = i DIV p2.", 1],
  ["i = i + strlen( s ) + p2.", 1],
  ["i = i + CONV f( s ).", 1],
  ["IF i + p2 > 1. ENDIF.", 1],
  ["i = abs( i + p2 ).", 1],
  ["i = i + abs( i + p2 ).", 1],
  ["i = i ** ( i + p2 ).", 1],
  ["i += p2.", 1],
  ["i -= s.", 1],
  ["i *= '1.5'.", 1],
  ["p2 /= p3.", 1],
  ["i += i + p2.", 1],
  // the same type
  ["i = i + 1.", 0],
  ["i = 1 + i * 2 - i / 7.", 0],
  ["i = i + CONV i( p2 ).", 0],
  ["i = CONV i( sy-datum ) + 1.", 0],
  // a date or time and a number of days or seconds
  ["d = sy-datum + 1.", 0],
  ["d = 1 + d.", 0],
  ["d = d - 7.", 0],
  ["d = d + i.", 0],
  ["d = - 1 + d.", 0],
  ["t = t + 60.", 0],
  ["t = t - i * 60.", 0],
  ["d = d + 7 * i.", 0],
  ["d = d + ( i - 1 ) * 7.", 0],
  ["d = d + strlen( s ).", 0],
  ["d += 1.", 0],
  ["d -= i.", 0],
  ["d += 7 * i.", 0],
  ["i = sy-datum - d.", 0],
  ["i = t - t.", 0],
  ["i = d - sy-datum + 1.", 0],
  ["i = ( d - sy-datum ) * 24.", 0],
  ["i = ( d - sy-datum ) DIV 7.", 0],
  ["i = d + 1 - sy-datum.", 0],
  ["d = d + ( d - sy-datum ).", 0],
  ["d = d + gen.", 0],
  ["d = d * <any>.", 0],
  // other calculations with a date or time
  ["i = d + sy-datum.", 1],
  ["i = d + 1 + sy-datum.", 1],
  ["i = d * 2.", 1],
  ["i = 2 * d + 1.", 1],
  ["i = ( d + 1 ) * 2.", 1],
  ["i = d DIV 7.", 1],
  ["i = d MOD 7.", 1],
  ["i = 1 - d.", 1],
  ["i = i - ( d + 1 ).", 1],
  ["i = - d + 1.", 1],
  ["i = d - t.", 1],
  ["i = d + t.", 1],
  ["i = d + p2.", 1],
  ["i = d - i8.", 1],
  ["i = d + '1'.", 1],
  ["i = d + s.", 1],
  ["i = d - sy-datum + p2.", 1],
  ["i = d + 7 * p2.", 1],
  ["d += p2.", 1],
  ["d += sy-datum.", 1],
  ["d += sy-datum + 1.", 1],
  ["i -= d.", 1],
  ["d *= 2.", 1],
  ["i = i + strlen( s ) + lines( tab ).", 0],
  ["p2 = p2 * 2 + '1.50'.", 0],
  ["f = f * '1.5'.", 0],
  ["i += 1.", 0],
  ["p2 += p2 * 2.", 0],
  ["i = 1 + 2.", 0],
  // not checked
  ["f = f ** i.", 0],
  ["x2 = x2 BIT-AND xs.", 0],
  ["s = s && c3.", 0],
  ["s &&= c3.", 0],
  ["i = i + <any>.", 0],
  ["i = i + gen.", 0],
  ["i = p2.", 0],
  ["IF i = p2. ENDIF.", 0],
];

const operands = (body: string) => source(body).replace(
  "    CONSTANTS const", "    TYPES ty_range TYPE RANGE OF i.\n    CONSTANTS const");
testRule(comparisons.map(c => ({abap: operands(c[0]), cnt: c[1], fix: c[1] ? false : undefined})),
         ImplicitConversion, {...off, comparisons: true}, "implicit_conversion, comparisons");
testRule(calculations.map(c => ({abap: operands(c[0]), cnt: c[1], fix: c[1] ? false : undefined})),
         ImplicitConversion, {...off, calculations: true}, "implicit_conversion, calculations");
testRule([
  // one of the types takes all values of the other one
  {abap: operands("IF i8 > i OR c3 = c30 OR s = c3 OR p2 + 1 > i. ENDIF."), cnt: 0},
  {abap: operands("i = i + i8 + p2."), cnt: 1},
  {abap: operands("p2 = i + p2."), cnt: 0},
  {abap: operands("IF i = s OR c3 = 'abcd' OR p2 = p3. ENDIF."), cnt: 3},
], ImplicitConversion, {...off, comparisons: true, calculations: true, allowLossless: true},
         "implicit_conversion, comparisons and calculations with allowLossless");

describe("implicit_conversion, parameter fixes", () => {
  for (const f of parameterFixes) {
    it(f.input, () => {
      const rule = new ImplicitConversion();
      rule.setConfig(onlyParameters);
      testRuleFixAll(calls(f.input), calls(f.output), rule);
    });
  }
});

describe("implicit_conversion, function modules", () => {
  const rsimp = (name: string, type: string) => `<RSIMP><PARAMETER>${name}</PARAMETER>${type}<OPTIONAL>X</OPTIONAL></RSIMP>`;
  const fugr = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_FUGR" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <AREAT>test</AREAT>
   <FUNCTIONS>
    <item>
     <FUNCNAME>Z_SET</FUNCNAME>
     <IMPORT>
      ${rsimp("NAME", "<TYP>ZCHAR3</TYP>")}
      ${rsimp("COUNT", "<TYP>I</TYP>")}
      ${rsimp("COUNT8", "<TYP>INT8</TYP>")}
      ${rsimp("TEXT", "<TYP>STRING</TYP>")}
      ${rsimp("GENERIC", "<TYP>C</TYP>")}
      ${rsimp("UNTYPED", "")}
      ${rsimp("VOIDED", "<TYP>CHAR30</TYP>")}
     </IMPORT>
    </item>
   </FUNCTIONS>
  </asx:values>
 </asx:abap>
</abapGit>`;
  const dtel = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_DTEL" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD04V>
    <ROLLNAME>ZCHAR3</ROLLNAME>
    <DATATYPE>CHAR</DATATYPE>
    <LENG>000003</LENG>
   </DD04V>
  </asx:values>
 </asx:abap>
</abapGit>`;

  function run(statement: string, allowLossless = false): string[] {
    const abap = `DATA i TYPE i.
DATA s TYPE string.
DATA name TYPE zchar3.
DATA p2 TYPE p LENGTH 8 DECIMALS 2.
${statement}`;
    const reg = new Registry()
      .addFile(new MemoryFile("zfoo.prog.abap", abap))
      .addFile(new MemoryFile("zset.fugr.xml", fugr))
      .addFile(new MemoryFile("zchar3.dtel.xml", dtel)).parse();
    const rule = new ImplicitConversion();
    rule.setConfig({...onlyParameters, allowLossless});
    return rule.initialize(reg).run(reg.getObject("PROG", "ZFOO")!).map(issue => {
      const edits = Object.values(issue.getDefaultFix()!)[0];
      return edits.map(e => e.newText).reverse().join("...");
    });
  }

  const tests: [string, string[]][] = [
    ["name = s", ["CONV zchar3( ... )"]],
    ["name = |abc|", ["CONV zchar3( ... )"]],
    ["name = 'abcd'", ["CONV zchar3( ... )"]],
    ["name = 1", ["CONV zchar3( ... )"]],
    ["count = p2 + 1", ["CONV i( ... )"]],
    ["count8 = i", ["CONV int8( ... )"]],
    ["text = name count = s", ["CONV string( ... )", "CONV i( ... )"]],
    ["name = name", []],
    ["name = 'abc'", []],
    ["name = CONV zchar3( s )", []],
    ["count = i + 1", []],
    ["count = 5", []],
    ["count = strlen( s )", []],
    ["text = |abc|", []],
    ["generic = i untyped = i voided = i", []],
    ["unknown = i", []],
  ];
  for (const [parameters, expected] of tests) {
    it(parameters, () => {
      expect(run(`CALL FUNCTION 'Z_SET' EXPORTING ${parameters}.`)).to.deep.equal(expected);
    });
  }

  it("the types must be the same, also with allowLossless", () => {
    expect(run("CALL FUNCTION 'Z_SET' EXPORTING count8 = i.", true).length).to.equal(1);
  });
  it("not checked, RFC and unknown function modules", () => {
    expect(run("CALL FUNCTION 'Z_SET' DESTINATION 'FOO' EXPORTING name = s.")).to.deep.equal([]);
    expect(run("CALL FUNCTION 'Z_OTHER' EXPORTING name = s.")).to.deep.equal([]);
  });
});

describe("implicit_conversion, messages of parameters, comparisons and calculations", () => {
  it("messages and positions", () => {
    const abap = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS run IMPORTING i TYPE i.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD run.
  ENDMETHOD.
ENDCLASS.
DATA i TYPE i.
DATA p TYPE p LENGTH 8 DECIMALS 2.
START-OF-SELECTION.
  lcl=>run( p + 1 ).
  IF i = p.
    i = i + p.
  ENDIF.`;
    const reg = new Registry().addFile(new MemoryFile("zfoo.prog.abap", abap)).parse();
    const rule = new ImplicitConversion();
    rule.setConfig({...off, parameters: true, comparisons: true, calculations: true});
    const issues = rule.initialize(reg).run(reg.getFirstObject()!)
      .map(i => i.getStart().getRow() + "," + i.getStart().getCol() + ": " + i.getMessage());
    expect(issues).to.deep.equal([
      `12,13: Implicit conversion from "p" to "i", use CONV or EXACT`,
      `13,10: Comparison of "i" with "p LENGTH 8 DECIMALS 2", use CONV or EXACT`,
      `14,13: Calculation with "i" and "p LENGTH 8 DECIMALS 2", use CONV or EXACT`,
    ]);
  });
});
