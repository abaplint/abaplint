import {IntegerDivisionRounds, IntegerDivisionRoundsConf} from "../../src/rules";
import {testRule, testRuleFix} from "./_utils";

const tests = [
  {abap: "parser error.", cnt: 0},

  // the ceiling idiom
  {abap: `DATA total_count TYPE i.
DATA page_size TYPE i.
DATA total_pages TYPE i.
total_pages = ( total_count + page_size - 1 ) / page_size.`, cnt: 1, fix: true},
  {abap: `DATA a TYPE i.
DATA b TYPE i.
DATA c TYPE i.
c = ( b + a - 1 ) / b.`, cnt: 1, fix: true},
  {abap: `DATA a TYPE i.
DATA b TYPE i.
DATA c TYPE i.
c = ( a - 1 + b ) / b.`, cnt: 1},
  {abap: `DATA a TYPE i.
DATA b TYPE i.
DATA c TYPE i.
c = ( ( a + b - 1 ) ) / b.`, cnt: 1},
  {abap: `DATA a TYPE int8.
DATA b TYPE i.
DATA c TYPE int8.
c = ( a + b - 1 ) / b + 1.`, cnt: 1},
  {abap: `DATA a TYPE i.
DATA b TYPE i.
DATA c TYPE i.
c = ( a + ( b * 2 ) - 1 ) / ( b * 2 ).`, cnt: 1},
  {abap: `TYPES: BEGIN OF ty_s,
         size TYPE i,
       END OF ty_s.
DATA s TYPE ty_s.
DATA a TYPE i.
DATA c TYPE i.
c = ( a + s-size - 1 ) / s-size.`, cnt: 1},
  {abap: `DATA a TYPE i.
DATA b TYPE i.
DATA(c) = ( a + b - 1 ) / b.`, cnt: 1},
  {abap: `DATA a TYPE i.
DATA b TYPE i.
DATA c TYPE i.
c = ( a + b - 1 ) / a.`, cnt: 1},
  {abap: `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS size RETURNING VALUE(rv) TYPE i.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD size.
    DATA a TYPE i.
    rv = ( lines( VALUE string_table( ) ) + a - 1 ) / a.
  ENDMETHOD.
ENDCLASS.`, cnt: 1},

  // the division inside ceil( ), floor( ) and trunc( )
  {abap: `DATA a TYPE i.
DATA b TYPE i.
DATA c TYPE i.
c = ceil( a / b ).`, cnt: 1, fix: false},
  {abap: `DATA a TYPE i.
DATA b TYPE i.
DATA c TYPE i.
c = floor( a * 100 / b ) + trunc( ( a / b ) ).`, cnt: 2},
  {abap: `DATA a TYPE i.
DATA b TYPE i.
DATA(c) = ceil( a / b ).`, cnt: 1},

  // not reported
  {abap: `DATA a TYPE i.
DATA b TYPE i.
DATA c TYPE i.
c = ( a + b - 1 ) DIV b.`, cnt: 0},
  {abap: `DATA a TYPE i.
DATA b TYPE i.
DATA c TYPE i.
c = a * 100 / b.`, cnt: 0},
  {abap: `DATA a TYPE i.
DATA b TYPE i.
DATA c TYPE i.
c = ( a + b - 1 ) / 2.`, cnt: 0},
  {abap: `DATA a TYPE i.
DATA b TYPE i.
DATA c TYPE i.
c = ( a + b - 2 ) / b.`, cnt: 0},
  {abap: `DATA a TYPE i.
DATA b TYPE i.
DATA c TYPE i.
c = 2 * ( a + b - 1 ) / b.`, cnt: 0},
  {abap: `DATA a TYPE i.
DATA b TYPE i.
DATA c TYPE i.
c = ceil( a / b + 1 ).`, cnt: 0},
  {abap: `DATA a TYPE i.
DATA b TYPE i.
DATA c TYPE i.
c = abs( a / b ).`, cnt: 0},
  {abap: `DATA a TYPE i.
DATA b TYPE i.
DATA c TYPE p LENGTH 10 DECIMALS 2.
c = ( a + b - 1 ) / b.`, cnt: 0},
  {abap: `DATA a TYPE i.
DATA b TYPE p LENGTH 10 DECIMALS 0.
DATA c TYPE i.
c = ( a + b - 1 ) / b.`, cnt: 0},
  {abap: `DATA a TYPE i.
DATA b TYPE f.
DATA c TYPE i.
c = ceil( a / b ).`, cnt: 0},
  {abap: `DATA a TYPE i.
DATA b TYPE decfloat34.
DATA(c) = ceil( a / b ).`, cnt: 0},
  {abap: `DATA a TYPE i.
DATA b TYPE p LENGTH 10 DECIMALS 0.
DATA c TYPE i.
c = ceil( a / 2 ) + b.`, cnt: 0},
  {abap: `DATA a TYPE i.
DATA b TYPE i.
DATA c TYPE i.
c = ceil( CONV decfloat34( a ) / b ).`, cnt: 0},
  {abap: `DATA a TYPE i.
DATA b TYPE void_type.
DATA c TYPE i.
c = ( a + b - 1 ) / b.`, cnt: 0},
  {abap: `DATA a TYPE i.
DATA c TYPE i.
c = ceil( a / cl_void=>size( ) ).`, cnt: 0},
  {abap: `DATA a TYPE i.
DATA b TYPE n LENGTH 5.
DATA c TYPE i.
c = ( a + b - 1 ) / b.`, cnt: 0},
  {abap: `FORM foo USING a TYPE numeric b TYPE i.
  DATA c TYPE i.
  c = ( a + b - 1 ) / b.
ENDFORM.`, cnt: 0},
  {abap: `DATA a TYPE i.
DATA b TYPE i.
DATA c TYPE i.
c = a / b.`, cnt: 0},
];

testRule(tests, IntegerDivisionRounds);

const all = new IntegerDivisionRoundsConf();
all.allIntegerDivisions = true;

const allTests = [
  {abap: `DATA a TYPE i.
DATA b TYPE i.
DATA c TYPE i.
c = a * 100 / b.`, cnt: 1, fix: false},
  {abap: `DATA a TYPE i.
DATA b TYPE i.
DATA(c) = a / b + ( a + b - 1 ) / b.`, cnt: 2},
  {abap: `DATA a TYPE i.
DATA b TYPE f.
DATA c TYPE i.
c = a / b.`, cnt: 0},
  {abap: `DATA a TYPE i.
DATA b TYPE i.
DATA c TYPE p LENGTH 10 DECIMALS 2.
c = a / b.`, cnt: 0},
];

testRule(allTests, IntegerDivisionRounds, all, "test integer_division_rounds with allIntegerDivisions");

const fixes = [
  {input: `DATA a TYPE i.
DATA b TYPE i.
DATA c TYPE i.
c = ( a + b - 1 ) / b.`,
  output: `DATA a TYPE i.
DATA b TYPE i.
DATA c TYPE i.
c = ( a + b - 1 ) DIV b.`},
];

testRuleFix(fixes, IntegerDivisionRounds);
