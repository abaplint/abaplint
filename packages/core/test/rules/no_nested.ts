import {expect} from "chai";
import {MemoryFile} from "../../src/files/memory_file";
import {Registry} from "../../src/registry";
import {NoNested, NoNestedConf} from "../../src/rules";
import {ABAPObject} from "../../src/objects/_abap_object";
import {Unknown} from "../../src/abap/2_statements/statements/_statement";

async function run(abap: string, options: Partial<NoNestedConf> = {}): Promise<string[]> {
  const reg = new Registry().addFile(new MemoryFile("zfoo.prog.abap", abap));
  await reg.parseAsync();
  const conf = Object.assign(new NoNestedConf(), {enabled: true}, options);
  const rule = new NoNested();
  rule.setConfig(conf);
  rule.initialize(reg);
  return rule.run(reg.getFirstObject()!).map(i => `${i.getStart().getRow()},${i.getStart().getCol()}: ${i.getMessage()}`);
}

const call = (name: string) => `Nested call of ${name}`;
const many = (name: string) => `Nested call of ${name}, it has more than one parameter`;
const deep = (name: string) => `Nested call of ${name}, more than 2 levels deep`;
const constructor = (name: string) => `Nested constructor expression ${name}`;

// "simple" is the result with allowSimpleCalls, only given when it differs
const expressions: {abap: string, expected: string[], simple?: string[]}[] = [
  {abap: "sdf lksjdf lkj sdf", expected: []},
  // calls
  {abap: "a( ).", expected: []},
  {abap: "a( b ).", expected: []},
  {abap: "a( b( ) ).", expected: ["1,4: " + call("b")], simple: []},
  {abap: "a( b( 1 ) ).", expected: ["1,4: " + call("b")], simple: []},
  {abap: "a( b( 'text' ) ).", expected: ["1,4: " + call("b")], simple: []},
  {abap: "a( b( x = 1 ) ).", expected: ["1,4: " + call("b")], simple: []},
  {abap: "a( b( EXPORTING x = 1 ) ).", expected: ["1,4: " + call("b")], simple: []},
  {abap: "a( b( IMPORTING x = y ) ).", expected: ["1,4: " + call("b")], simple: []},
  {abap: "a( b( x = 1 y = 2 ) ).", expected: ["1,4: " + call("b")], simple: ["1,4: " + many("b")]},
  {abap: "a( b( EXPORTING x = 1 IMPORTING y = z ) ).", expected: ["1,4: " + call("b")], simple: ["1,4: " + many("b")]},
  {abap: "a( b( IMPORTING x = y CHANGING z = w ) ).", expected: ["1,4: " + call("b")], simple: ["1,4: " + many("b")]},
  {abap: "a( x = b( ) y = c( 1 ) ).", expected: ["1,8: " + call("b")], simple: []},
  {abap: "a( EXPORTING x = 1 y = b( ) ).", expected: ["1,24: " + call("b")], simple: []},
  {abap: "a( b( c( ) ) ).", expected: ["1,4: " + call("b")], simple: []},
  {abap: "a( b( c( d( ) ) ) ).", expected: ["1,4: " + call("b")], simple: ["1,10: " + deep("d")]},
  {abap: "a( b( c( x = 1 y = 2 ) ) ).", expected: ["1,4: " + call("b")], simple: ["1,7: " + many("c")]},
  {abap: "a( 1 + b( ) ).", expected: ["1,8: " + call("b")], simple: []},
  {abap: "a( |{ b( ) }| ).", expected: ["1,7: " + call("b")], simple: []},
  {abap: "a( tab[ b( ) ] ).", expected: ["1,9: " + call("b")], simple: []},
  {abap: "a( lcl=>b( ) ).", expected: ["1,9: " + call("b")], simple: []},
  // next to each other
  {abap: "x = a( ) + b( ).", expected: []},
  {abap: "x = ( a( ) + 1 ) * b( ).", expected: []},
  {abap: "x = |{ a( ) }{ b( ) }|.", expected: []},
  {abap: "x = tab[ a( ) ].", expected: []},
  {abap: "IF a( ) = b( ).\nENDIF.", expected: []},
  {abap: "x = CONV i( y ) + a( ).", expected: []},
  {abap: "x = CONV i( y ) + CONV i( z ).", expected: []},
  // chains
  {abap: "a( )->b( ).", expected: []},
  {abap: "a( )->b( )->c( 1 ).", expected: []},
  {abap: "NEW a( )->b( ).", expected: []},
  {abap: "CAST a( o )->b( 1 ).", expected: []},
  {abap: "a( )->b( c( ) ).", expected: ["1,10: " + call("c")], simple: []},
  {abap: "a( b( )->c( d( ) ) ).", expected: ["1,4: " + call("b")], simple: []},
  // built-in functions
  {abap: "x = lines( a( ) ).", expected: []},
  {abap: "x = strlen( condense( y ) ).", expected: []},
  {abap: "x = condense( val = to_upper( a( ) ) ).", expected: []},
  {abap: "a( lines( tab ) ).", expected: []},
  {abap: "a( lines( b( ) ) ).", expected: ["1,11: " + call("b")], simple: []},
  {abap: "a( b( lines( c( ) ) ) ).", expected: ["1,4: " + call("b")], simple: []},
  {abap: "x = me->lines( a( ) ).", expected: ["1,16: " + call("a")], simple: []},
  {abap: "a( me->lines( tab ) ).", expected: ["1,8: " + call("lines")], simple: []},
  {abap: "x = xsdbool( a( ) = b( ) ).", expected: []},
  {abap: "a( xsdbool( x = 1 ) ).", expected: []},
  {abap: "a( xsdbool( b( ) = 1 ) ).", expected: ["1,13: " + call("b")], simple: []},
  // constructor expressions
  {abap: "x = VALUE #( ).", expected: []},
  {abap: "x = VALUE #( ( x = 1 ) ( x = 2 ) ).", expected: []},
  {abap: "x = VALUE #( x = b( ) ).", expected: ["1,18: " + call("b")], simple: []},
  {abap: "x = VALUE #( ( x = b( ) ) ).", expected: ["1,20: " + call("b")], simple: []},
  {abap: "x = VALUE #( x = b( c( ) ) ).", expected: ["1,18: " + call("b")], simple: []},
  {abap: "x = VALUE #( x = b( c( d( ) ) ) ).", expected: ["1,18: " + call("b")], simple: ["1,24: " + deep("d")]},
  {abap: "x = VALUE #( x = VALUE #( ) ).", expected: ["1,18: " + constructor("VALUE")]},
  {abap: "a( NEW b( ) ).", expected: ["1,4: " + constructor("NEW")]},
  {abap: "a( VALUE #( ) ).", expected: ["1,4: " + constructor("VALUE")]},
  {abap: "a( cast lcl( o ) ).", expected: ["1,4: " + constructor("CAST")]},
  {abap: "a( REF #( x ) ).", expected: ["1,4: " + constructor("REF")]},
  {abap: "a( lines( VALUE t( ) ) ).", expected: ["1,11: " + constructor("VALUE")]},
  {abap: "x = lines( VALUE t( ) ).", expected: []},
  {abap: "x = NEW a( b( ) ).", expected: ["1,12: " + call("b")], simple: []},
  {abap: "x = CAST a( b( ) ).", expected: ["1,13: " + call("b")], simple: []},
  {abap: "x = CONV i( CONV f( y ) ).", expected: ["1,13: " + constructor("CONV")]},
  {abap: "x = CORRESPONDING #( b( ) ).", expected: ["1,22: " + call("b")], simple: []},
  {abap: "x = COND #( WHEN b( ) = 1 THEN 2 ).", expected: ["1,18: " + call("b")], simple: []},
  {abap: "x = COND #( WHEN y = 1 THEN 2 ELSE THROW lcx( ) ).", expected: []},
  {abap: "x = SWITCH #( y WHEN 1 THEN b( ) ).", expected: ["1,29: " + call("b")], simple: []},
  {abap: "x = REDUCE i( INIT s = 0 FOR w IN tab NEXT s = s + b( w ) ).", expected: ["1,52: " + call("b")], simple: []},
  // statements
  {abap: "CALL METHOD a( b( ) ).", expected: ["1,16: " + call("b")], simple: []},
  {abap: "CALL METHOD a EXPORTING x = b( ).", expected: []},
  {abap: "CALL FUNCTION 'A' EXPORTING x = b( ).", expected: []},
  {abap: "RAISE EXCEPTION NEW lcx( x = b( ) ).", expected: ["1,30: " + call("b")], simple: []},
  {abap: "a( b( ) ).\nc( d( ) ).", expected: ["1,4: " + call("b"), "2,4: " + call("d")], simple: []},
];

// "both" is the result together with allowSimpleCalls, only given when it differs
const constructors: {abap: string, expected: string[], both?: string[]}[] = [
  {abap: "me->set_count( CONV #( amount ) ).", expected: []},
  {abap: "a( x = conv #( b ) y = EXACT #( c ) ).", expected: []},
  {abap: "a( CORRESPONDING #( b ) ).", expected: []},
  {abap: "a( REF #( b ) ).", expected: []},
  {abap: "a( CAST lcl( b ) ).", expected: []},
  {abap: "a( CAST lcl( b )->c ).", expected: []},
  {abap: "a( lines( CONV t( b ) ) ).", expected: []},
  {abap: "x = CONV i( CONV f( y ) ).", expected: []},
  {abap: "x = VALUE #( ( y = CONV #( z ) ) ).", expected: []},
  {abap: "x = NEW lcl( CONV #( z ) ).", expected: []},
  // the others
  {abap: "a( VALUE #( ) ).", expected: ["1,4: " + constructor("VALUE")]},
  {abap: "a( NEW b( ) ).", expected: ["1,4: " + constructor("NEW")]},
  {abap: "a( COND #( WHEN b = 1 THEN 2 ) ).", expected: ["1,4: " + constructor("COND")]},
  {abap: "x = VALUE #( address = VALUE #( city = y ) ).", expected: ["1,24: " + constructor("VALUE")]},
  // inside and behind an allowed one
  {abap: "a( CONV #( me->add( a = 1 b = 2 ) ) ).", expected: ["1,16: " + call("add")], both: ["1,16: " + many("add")]},
  {abap: "a( CONV #( b( ) ) ).", expected: ["1,12: " + call("b")], both: []},
  {abap: "a( CONV #( b( c( ) ) ) ).", expected: ["1,12: " + call("b")], both: ["1,15: " + deep("c")]},
  {abap: "a( CONV #( VALUE t( ) ) ).", expected: ["1,12: " + constructor("VALUE")]},
  {abap: "a( CONV i( b ) + c( ) ).", expected: ["1,18: " + call("c")], both: []},
  // BASE
  {abap: "line = VALUE #( BASE CORRESPONDING #( order ) position = 1 ).", expected: []},
  {abap: "order = VALUE #( BASE VALUE #( ) id = 1 ).", expected: []},
  {abap: "order = VALUE #( BASE VALUE #( BASE VALUE #( ) id = 1 ) name = 2 ).", expected: []},
  {abap: "tab = VALUE #( BASE FILTER #( all WHERE id = 1 ) ( id = 2 ) ).", expected: []},
  {abap: "tab = VALUE #( BASE COND #( WHEN a = 1 THEN b ) ( id = 2 ) ).", expected: []},
  {abap: "x = NEW ty( BASE VALUE #( ) id = 1 ).", expected: []},
  {abap: "x = CORRESPONDING #( BASE ( VALUE #( id = 1 ) ) order ).", expected: []},
  {abap: "x = VALUE #( BASE VALUE #( ) y = VALUE #( ) ).", expected: ["1,34: " + constructor("VALUE")]},
  {abap: "x = VALUE #( BASE VALUE #( y = VALUE #( ) ) z = 1 ).", expected: ["1,32: " + constructor("VALUE")]},
  {abap: "x = VALUE #( BASE b( ) y = 1 ).", expected: ["1,19: " + call("b")], both: []},
  {abap: "x = VALUE #( BASE b( VALUE #( ) ) y = 1 ).", expected: ["1,19: " + call("b")], both: ["1,22: " + constructor("VALUE")]},
];

const declarations: {title: string, abap: string, expected: string[]}[] = [
  {title: "flat", abap: "TYPES: BEGIN OF a,\n  f TYPE i,\nEND OF a,\nBEGIN OF b,\n  f TYPE i,\nEND OF b.", expected: []},
  {title: "three levels", abap: `TYPES: BEGIN OF a,
  BEGIN OF b,
    BEGIN OF c,
      f TYPE i,
    END OF c,
  END OF b,
END OF a.`, expected: ["2,12: Nested BEGIN OF b", "3,14: Nested BEGIN OF c"]},
  ...["DATA", "STATICS", "CONSTANTS"].map(keyword => {
    const value = keyword === "CONSTANTS" ? " VALUE 1" : "";
    return {title: keyword, abap: `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS m.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD m.
    ${keyword}: BEGIN OF a,
      BEGIN OF b,
        f TYPE i${value},
      END OF b,
    END OF a.
  ENDMETHOD.
ENDCLASS.`, expected: ["8,16: Nested BEGIN OF b"]};
  }),
  {title: "CLASS-DATA", abap: `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-DATA: BEGIN OF a,
      BEGIN OF b,
        f TYPE i,
      END OF b,
    END OF a.
ENDCLASS.`, expected: ["4,16: Nested BEGIN OF b"]},
  {title: "common part", abap: `DATA: BEGIN OF COMMON PART c,
  BEGIN OF a,
    f TYPE i,
  END OF a,
END OF COMMON PART.`, expected: []},
];

describe("Rule: no_nested", () => {
  for (const test of expressions) {
    it(test.abap, async () => {
      expect(await run(test.abap)).to.deep.equal(test.expected);
    });
    it(test.abap + " allowSimpleCalls", async () => {
      expect(await run(test.abap, {allowSimpleCalls: true})).to.deep.equal(test.simple ?? test.expected);
    });
  }

  for (const test of constructors) {
    it(test.abap + " allowSimpleConstructors", async () => {
      expect(await run(test.abap, {allowSimpleConstructors: true})).to.deep.equal(test.expected);
    });
    it(test.abap + " both options", async () => {
      expect(await run(test.abap, {allowSimpleConstructors: true, allowSimpleCalls: true})).to.deep.equal(test.both ?? test.expected);
    });
    it(test.abap + " is parsed", async () => {
      const file = new MemoryFile("zfoo.prog.abap", test.abap);
      const reg = await new Registry().addFile(file).parseAsync();
      expect(reg.getFirstObject()).to.not.equal(undefined);
      const statements = (reg.getFirstObject() as ABAPObject).getABAPFiles()[0].getStatements();
      expect(statements.map(s => s.get() instanceof Unknown)).to.deep.equal([false]);
    });
  }

  it("allowSimpleConstructors is off by default", async () => {
    expect(new NoNested().getConfig().allowSimpleConstructors).to.equal(false);
    expect(await run("a( CONV #( b ) ).")).to.deep.equal(["1,4: " + constructor("CONV")]);
    expect(await run("x = VALUE #( BASE VALUE #( ) y = 1 ).")).to.deep.equal(["1,19: " + constructor("VALUE")]);
  });

  for (const test of declarations) {
    it("declarations, " + test.title, async () => {
      expect(await run(test.abap)).to.deep.equal(test.expected);
    });
  }

  const both = "a( b( ) ).\nTYPES: BEGIN OF a,\n  BEGIN OF b,\n    f TYPE i,\n  END OF b,\nEND OF a.";

  it("only declarations", async () => {
    expect(await run(both, {expressions: false})).to.deep.equal(["3,12: Nested BEGIN OF b"]);
  });

  it("only expressions", async () => {
    expect(await run(both, {declarations: false})).to.deep.equal(["1,4: " + call("b")]);
  });

  it("not enabled by default", async () => {
    expect(new NoNested().getConfig().enabled).to.equal(false);
    expect(await run(both, {enabled: false})).to.deep.equal([]);
  });

  it("the examples", async () => {
    const meta = new NoNested().getMetadata();
    expect((await run(meta.badExample!)).length).to.equal(2);
    expect(await run(meta.goodExample!)).to.deep.equal([]);
  });
});
