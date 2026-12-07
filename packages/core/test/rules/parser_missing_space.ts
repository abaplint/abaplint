import {expect} from "chai";
import {testRule} from "./_utils";
import {ParserMissingSpace} from "../../src/rules/parser_missing_space";
import {Registry} from "../../src/registry";
import {MemoryFile} from "../../src/files/memory_file";
import {IRegistry} from "../../src/_iregistry";

const tests = [
  {abap: "ro_html->add('foo' && 'bar' ).", cnt: 1},
  {abap: "moo('sdf').", cnt: 1},
  {abap: "moo( bar).", cnt: 1},
  {abap: "moo( 'sdf' ).", cnt: 0},
  {abap: "moo( bar ).", cnt: 0},
  {abap: "moo( 'sdf').", cnt: 1},
  {abap: "moo('sdf' ).", cnt: 1},
  {abap: "PERFORM ('DYNAMIC').", cnt: 0},
  {abap: "IF ( foo = 'bar').", cnt: 1},
  {abap: "IF ( foo = 'bar' ).", cnt: 0},
  {abap: "IF (foo = 'bar' ).", cnt: 1},
  {abap: "IF (method( ) = 2 ).", cnt: 1},
  {abap: "IF token-str EQ'RETURNING'. ENDIF.", cnt: 1},
  {abap: "IF bar ='RETURNING'. ENDIF.", cnt: 1},
  {abap: "IF token-str EQ 'RETURNING'. ENDIF.", cnt: 0},
  {abap: "IF bar = 'RETURNING'. ENDIF.", cnt: 0},
  {abap: "DATA(test) = VALUE string_table( ( `( 1 =`) ).", cnt: 1},
  {abap: "DATA(test) = VALUE string_table( (`( 1 =` ) ).", cnt: 1},
  {abap: "DATA(test) = VALUE string_table( ( `( 1 =` ) ).", cnt: 0},
  {abap: `SELECT * FROM t100 WHERE ( msgnr BETWEEN '001' AND '010' OR msgnr = '050').`, cnt: 1},
  {abap: `SELECT * FROM t100 WHERE ( msgnr BETWEEN '001' AND '010' OR msgnr = '050' ).`, cnt: 0},
  {abap: "LOOP AT tab WHERE ( field EQ 'B' ).", cnt: 0},
  {abap: "LOOP AT tab WHERE ( field EQ 'B').", cnt: 1},
  {abap: "RAISE EXCEPTION NEW zcx_excel( i_message = 'Worksheet not found.' ).", cnt: 0},
  {abap: "RAISE EXCEPTION NEW zcx_excel( i_message = 'Worksheet not found.').", cnt: 1},
  {abap: "RAISE EXCEPTION NEW zcx_excel( i_message).", cnt: 1},
  {abap: "rv_empty = boolc( strlen( mv_str) = 0 ).", cnt: 1},
  {abap: "rv_empty = boolc( strlen( mv_str ) = 0 ).", cnt: 0},
  {abap: "cl_abap_unit_assert=>assert_initial( cut->parse( `Portable Network Graphics`) ).", cnt: 1},
  {abap: "cl_abap_unit_assert=>assert_initial( cut->parse( `Portable Network Graphics` ) ).", cnt: 0},
  {abap: "DATA(ls_foo) = VALUE foo( tknum = '0000000001').", cnt: 1},
  {abap: "DATA(ls_foo) = VALUE foo( tknum = '0000000001' ).", cnt: 0},
  {abap: "foo = CONV #('DEFAULT' ).", cnt: 1},
  {abap: "DATA(subrc) = CONV sy-subrc( syst-subrc ). ", cnt: 0},
  {abap: "DATA(foo) = xsdbool( line_exists( positions[ ('MATERIAL') = <position>-material ] ) ).", cnt: 0},
  {abap: "IF is_abc( )= abap_true. ENDIF.", cnt: 1},
  {abap: "DATA(lv)= ( 1 + 2 ).", cnt: 1},
  {abap: "DATA(lv)= 1 + 2.", cnt: 1},
  // no space is allowed in dynamic parts, text symbols, offset and length
  {abap: "ASSIGN ref->('NAME') TO <fs>.", cnt: 0},
  {abap: "ASSIGN ref->(foo) TO <fs>.", cnt: 0},
  {abap: "ASSIGN struc-('NAME') TO <fs>.", cnt: 0},
  {abap: "CALL METHOD (foo)=>('BAR').", cnt: 0},
  {abap: "SORT tab BY (foo).", cnt: 0},
  {abap: "foo = 'abc'(001).", cnt: 0},
  {abap: "IF foo = 'a'(002). ENDIF.", cnt: 0},
  {abap: "foo = foo+1(2).", cnt: 0},
  {abap: "foo = foo(2).", cnt: 0},
  {abap: "ASSIGN struc-(foo) TO <fs>.", cnt: 0},
  // identifiers before the closing parenthesis of constructor expressions and boolean functions
  {abap: "foo = CONV string( foo).", cnt: 1},
  {abap: "foo = COND #( WHEN lv = 1 THEN foo).", cnt: 1},
  {abap: "foo = SWITCH #( lv WHEN 1 THEN foo).", cnt: 1},
  {abap: "foo = xsdbool( lv = 1).", cnt: 1},
  {abap: "foo = boolc( lv = 1).", cnt: 1},
  // literal directly before the closing bracket of a table expression
  {abap: "IF line_exists( lt_tab[ key1 = lv_key key2 = 'ABC'] ). ENDIF.", cnt: 1},
  {abap: "IF line_exists( lt_tab[ key1 = lv_key key2 = 'ABC' ] ). ENDIF.", cnt: 0},
  {abap: "lv_val = lt_tab[ key1 = 'ABC']-field.", cnt: 1},
  {abap: "lv_val = lt_tab[ key1 = 'ABC' ]-field.", cnt: 0},
  {abap: "lv_val = lt_tab[ key1 = 'ABC']-field / 10.", cnt: 1},
  {abap: "lv_val = lt_tab[ key1 = 'ABC' ]-field / 10.", cnt: 0},
  {abap: "IF lt_tab[ key1 = 'ABC']-field = 'A'. ENDIF.", cnt: 1},
  {abap: "IF lt_tab[ key1 = 'ABC' ]-field = 'A'. ENDIF.", cnt: 0},
  {abap: "lv_val = lt_tab[ lv_key].", cnt: 1},
  // literal directly before the closing brace of a string template expression
  {abap: "lv_val = |{ lv_num WIDTH = 10 ALIGN = RIGHT PAD = '0'}|.", cnt: 1},
  {abap: "lv_val = |{ lv_num WIDTH = 10 ALIGN = RIGHT PAD = '0' }|.", cnt: 0},
  {abap: "lv_val = |{ `0`}|.", cnt: 1},
  {abap: "lv_val = |{ 'a'}x{ 'b' }|.", cnt: 1},
  {abap: "lv_val = |{ 'a' }x{ 'b' }|.", cnt: 0},
  // literal directly after the opening parenthesis of a host expression
  {abap: "SELECT SINGLE objnr FROM jest WHERE objnr = @('OR' && lv_obj(12) ) INTO @DATA(ls_row).", cnt: 1},
  {abap: "SELECT SINGLE objnr FROM jest WHERE objnr = @( 'OR' && lv_obj(12) ) INTO @DATA(ls_row).", cnt: 0},
  // comma touching the parenthesis of an SQL expression, plain fields and a single field in parentheses are not reported
  {abap: "SELECT a~f1,a~f2,( a~f1 && a~f2 ) AS combined INTO TABLE @DATA(lt_tab) FROM t1 AS a.", cnt: 1},
  {abap: "SELECT a~f1,a~f2, ( a~f1 && a~f2 ) AS combined INTO TABLE @DATA(lt_tab) FROM t1 AS a.", cnt: 0},
  {abap: "SELECT a~f1,a~f2 INTO TABLE @DATA(lt_tab) FROM t1 AS a.", cnt: 0},
  {abap: "SELECT a~f1,( a~f2 ) AS x INTO TABLE @DATA(lt_tab) FROM t1 AS a.", cnt: 0},
];

testRule(tests, ParserMissingSpace);

describe("parser_missing_space, long statements", function () {
  // note that timeout() only works inside function()
  this.timeout(250);

  // 500 operands stays below the depth where the parser exhausts the call stack in a fresh process
  const concatenation = "result = " + Array.from({length: 500}, () => "`a`").join(" && ") + ".";

  let reg: IRegistry;

  before(function () {
    // parsing is not what is measured, it gets its own time limit
    this.timeout(5000);
    const abap = Array.from({length: 10}, () => concatenation).join("\n");
    reg = new Registry().addFile(new MemoryFile("zfoo.prog.abap", abap)).parse();
  });

  it("ten 500 operand string concatenations, checked within the time limit", () => {
    const issues = new ParserMissingSpace().initialize(reg).run(reg.getFirstObject()!);
    expect(issues.length).to.equals(0);
  });
});

describe("parser_missing_space, issue positions", () => {
  const positions = [
    {abap: "DATA(ls_foo) = VALUE foo( tknum = '0000000001').", col: 47},
    {abap: "foo = CONV #('DEFAULT' ).", col: 14},
    {abap: "moo( 'sdf').", col: 11},
    {abap: "IF bar ='X'. ENDIF.", col: 9},
    {abap: "IF ( foo = 'bar').", col: 17},
    // several missing spaces, the leftmost is reported
    {abap: "IF (foo = 'bar').", col: 5},
    {abap: "lv_val = lt_tab[ key1 = 'ABC']-field.", col: 30},
    {abap: "lv_val = |{ lv_num PAD = '0'}|.", col: 29},
    {abap: "SELECT SINGLE objnr FROM jest WHERE objnr = @('OR' && lv_obj(12) ) INTO @DATA(ls_row).", col: 47},
    {abap: "SELECT a~f1,a~f2,( a~f1 && a~f2 ) AS combined INTO TABLE @DATA(lt_tab) FROM t1 AS a.", col: 18},
  ];

  for (const test of positions) {
    it("\"" + test.abap + "\" reported at column " + test.col, () => {
      const reg = new Registry().addFile(new MemoryFile("zfoo.prog.abap", test.abap)).parse();
      const issues = new ParserMissingSpace().initialize(reg).run(reg.getFirstObject()!);
      expect(issues.length).to.equals(1);
      expect(issues[0].getStart().getRow()).to.equal(1);
      expect(issues[0].getStart().getCol()).to.equal(test.col);
    });
  }
});