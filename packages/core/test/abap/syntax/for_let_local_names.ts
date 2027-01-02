import {expect} from "chai";
import {runProgram} from "./_syntax_utils";
import {MemoryFile} from "../../../src/files/memory_file";
import {Registry} from "../../../src/registry";
import {ABAPObject} from "../../../src/objects/_abap_object";
import {SyntaxLogic} from "../../../src/abap/5_syntax/syntax";
import {Position} from "../../../src/position";

// Local names of FOR and LET, each case checked against the syntax check of an ABAP 7.58 system (A4H 816), #4561
const header = `
TYPES: BEGIN OF ty,
         k1 TYPE c LENGTH 3,
         k2 TYPE i,
         v  TYPE i,
       END OF ty.
TYPES ty_tab TYPE STANDARD TABLE OF ty WITH EMPTY KEY.
TYPES: BEGIN OF ty2,
         n     TYPE i,
         other TYPE string,
       END OF ty2.
TYPES ty_tab2 TYPE STANDARD TABLE OF ty2 WITH EMPTY KEY.
DATA tab TYPE ty_tab.
DATA tab2 TYPE ty_tab2.
`;

describe("syntax.ts, FOR and LET local names", () => {

  it("FOR, name of a data object of the procedure", () => {
    // A4H 816: "WA" was already declared.
    const issues = runProgram(header + `
DATA wa TYPE ty.
DATA(r) = VALUE string_table( FOR wa IN tab ( |{ wa-k1 }| ) ).`);
    expect(issues[0]?.getMessage()).to.equal("Variable wa already defined");
  });

  it("FOR GROUPS, name of a data object of the procedure", () => {
    // A4H 816: "GRP" was already declared.
    const issues = runProgram(header + `
DATA grp TYPE i.
DATA(r) = VALUE string_table( FOR GROUPS grp OF wa IN tab GROUP BY wa-k1 ( |{ grp }| ) ).`);
    expect(issues[0]?.getMessage()).to.equal("Variable grp already defined");
  });

  it("FOR, name of a method parameter", () => {
    // A4H 816: "P" was already declared.
    const issues = runProgram(header + `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS c IMPORTING p TYPE i.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD c.
    DATA(r) = VALUE string_table( FOR p IN tab ( |{ p-k1 }| ) ).
  ENDMETHOD.
ENDCLASS.`);
    expect(issues[0]?.getMessage()).to.equal("Variable p already defined");
  });

  it("LET, name of a data object of the procedure", () => {
    // A4H 816: "X" was already declared.
    const issues = runProgram(header + `
DATA x TYPE i.
DATA(r) = VALUE string_table( LET x = 1 IN ( |{ x }| ) ).`);
    expect(issues[0]?.getMessage()).to.equal("Variable x already defined");
  });

  it("FOR, name of an attribute, ok, the attribute is only obscured", () => {
    // A4H 816: warning, Field "M" obscures a global field with the same name.
    const issues = runProgram(header + `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    DATA m TYPE i.
    METHODS c.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD c.
    DATA(r) = VALUE string_table( FOR m IN tab ( |{ m-k1 }| ) ).
  ENDMETHOD.
ENDCLASS.`);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("LET, name of an attribute, ok, the attribute is only obscured", () => {
    // A4H 816: warning, Field "M" obscures a global field with the same name.
    const issues = runProgram(header + `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    DATA m TYPE i.
    METHODS c.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD c.
    DATA(r) = VALUE string_table( LET m = 1 IN ( |{ m }| ) ).
  ENDMETHOD.
ENDCLASS.`);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("FOR, same name in two expressions with different types", () => {
    // A4H 816: "M" was already declared with the type "TY" and cannot be used with the type "TY2" here.
    const issues = runProgram(header + `
DATA(r1) = VALUE string_table( FOR m IN tab ( |{ m-k1 }| ) ).
DATA(r2) = VALUE string_table( FOR m IN tab2 ( m-other ) ).`);
    expect(issues[0]?.getMessage()).to.equal("Variable m already defined with a different type");
  });

  it("LET, same name in two expressions with different types", () => {
    // A4H 816: "X" was already declared with the type "I" and cannot be used with the type "STRING" here.
    const issues = runProgram(header + `
DATA(r1) = VALUE string_table( LET x = 1 IN ( |{ x }| ) ).
DATA(r2) = VALUE string_table( LET x = \`a\` IN ( x ) ).`);
    expect(issues[0]?.getMessage()).to.equal("Variable x already defined with a different type");
  });

  it("FOR and LET, same name with different types in a method", () => {
    // A4H 816: "M" was already declared with the type "TY" and cannot be used with the type "I" here.
    const issues = runProgram(header + `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS c IMPORTING tab TYPE ty_tab.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD c.
    DATA(r1) = VALUE string_table( FOR m IN tab ( |{ m-k1 }| ) ).
    DATA(r2) = VALUE string_table( LET m = 1 IN ( |{ m }| ) ).
  ENDMETHOD.
ENDCLASS.`);
    expect(issues[0]?.getMessage()).to.equal("Variable m already defined with a different type");
  });

  it("FOR, same name in two expressions with the same type, ok", () => {
    const issues = runProgram(header + `
DATA(r1) = VALUE string_table( FOR m IN tab ( |{ m-k1 }| ) ).
DATA(r2) = VALUE string_table( FOR m IN tab ( |{ m-v }| ) ).`);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("FOR, same name with different types in two methods, ok", () => {
    const issues = runProgram(header + `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS a IMPORTING tab TYPE ty_tab.
    METHODS b IMPORTING tab2 TYPE ty_tab2.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD a.
    DATA(r) = VALUE string_table( FOR x IN tab ( |{ x-k1 }| ) ).
  ENDMETHOD.
  METHOD b.
    DATA(r) = VALUE string_table( FOR x IN tab2 ( x-other ) ).
  ENDMETHOD.
ENDCLASS.`);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });


  // a FOR or LET name stays declared for the rest of the procedure,
  // activation on a system 2026-11-25: "TOTAL was already declared"
  it("FOR, then an inline DATA of the same name in the method", () => {
    const issues = runProgram(header + `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS a.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD a.
    DATA(r) = VALUE string_table( FOR total IN tab ( |{ total-k1 }| ) ).
    DATA(total) = VALUE #( tab[ 1 ] OPTIONAL ).
  ENDMETHOD.
ENDCLASS.`);
    expect(issues[0]?.getMessage()).to.equal(`Variable name "total" already defined`);
  });

  it("FOR, then a DATA of the same name", () => {
    const issues = runProgram(header + `
DATA(r) = VALUE string_table( FOR row IN tab ( |{ row-k1 }| ) ).
DATA row TYPE ty.`);
    expect(issues[0]?.getMessage()).to.equal(`Variable name "row" already defined`);
  });

  it("LET, then an inline DATA of the same name", () => {
    const issues = runProgram(header + `
DATA(r) = VALUE string_table( LET y = 1 IN ( |{ y }| ) ).
DATA(y) = 2.`);
    expect(issues[0]?.getMessage()).to.equal(`Variable name "y" already defined`);
  });

  it("FOR in one method, inline DATA of the same name in another method, ok", () => {
    const issues = runProgram(header + `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS a.
    METHODS b.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD a.
    DATA(r) = VALUE string_table( FOR total IN tab ( |{ total-k1 }| ) ).
  ENDMETHOD.
  METHOD b.
    DATA(total) = VALUE #( tab[ 1 ] OPTIONAL ).
  ENDMETHOD.
ENDCLASS.`);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  it("FOR, then a name of a nested FOR in the method, same type, ok", () => {
    const issues = runProgram(header + `
DATA(r1) = VALUE string_table( FOR m IN tab ( |{ m-k1 }| ) ).
DATA(r2) = VALUE string_table( FOR n IN tab ( LINES OF VALUE string_table( FOR m IN tab ( |{ m-k1 }{ n-k1 }| ) ) ) ).`);
    expect(issues[0]?.getMessage()).to.equal(undefined);
  });

  const groupErrors = [
    {name: "work area, name of a data object", message: "Variable wa already defined", abap: `
DATA wa TYPE string.
ints = VALUE #( FOR GROUPS g OF wa IN tab GROUP BY wa-v ( 1 ) ).`},
    {name: "work area, name of a data object, no group name", message: "Variable wa already defined", abap: `
DATA wa TYPE string.
ints = VALUE #( FOR GROUPS OF wa IN tab GROUP BY wa-v ( 1 ) ).`},
    {name: "work area, name of a field symbol", message: "Variable <wa> already defined", abap: `
FIELD-SYMBOLS <wa> TYPE ty.
ints = VALUE #( FOR GROUPS g OF <wa> IN tab GROUP BY <wa>-v ( 1 ) ).`},
    {name: "work area, name of an enclosing FOR", message: "Variable wa already defined", abap: `
ints = VALUE #( FOR wa IN tab FOR GROUPS g OF wa IN tab GROUP BY wa-v ( 1 ) ).`},
    {name: "group, name of the work area", message: "Variable wa already defined", abap: `
ints = VALUE #( FOR GROUPS wa OF wa IN tab GROUP BY wa-v ( 1 ) ).`},
    {name: "work area reused with a different type", message: "Variable wa already defined with a different type", abap: `
ints = VALUE #( FOR GROUPS g1 OF wa IN tab GROUP BY wa-v ( 1 ) ).
ints = VALUE #( FOR GROUPS g2 OF wa IN tab2 GROUP BY wa-n ( 1 ) ).`},
    {name: "work area reused with a different type, no group name", message: "Variable wa already defined with a different type", abap: `
ints = VALUE #( FOR GROUPS OF wa IN tab GROUP BY wa-v ( 1 ) ).
ints = VALUE #( FOR GROUPS OF wa IN tab2 GROUP BY wa-n ( 1 ) ).`},
    {name: "field symbol reused with a different type", message: "Variable <wa> already defined with a different type", abap: `
ints = VALUE #( FOR GROUPS g1 OF <wa> IN tab GROUP BY <wa>-v ( 1 ) ).
ints = VALUE #( FOR GROUPS g2 OF <wa> IN tab2 GROUP BY <wa>-n ( 1 ) ).`},
    {name: "work area reused from FOR with a different type", message: "Variable wa already defined with a different type", abap: `
ints = VALUE #( FOR wa IN tab ( wa-v ) ).
ints = VALUE #( FOR GROUPS g OF wa IN tab2 GROUP BY wa-n ( 1 ) ).`},
    {name: "group reused with a different type", message: "Variable g already defined with a different type", abap: `
ints = VALUE #( FOR GROUPS g OF wa IN tab GROUP BY wa-k1 ( 1 ) ).
ints = VALUE #( FOR GROUPS g OF wa IN tab GROUP BY wa-v ( 1 ) ).`},
    {name: "group reused with a different type, calculated keys", message: "Variable g already defined with a different type", abap: `
ints = VALUE #( FOR GROUPS g OF wa IN tab GROUP BY wa-v + 1 ( 1 ) ).
ints = VALUE #( FOR GROUPS g OF wa IN tab GROUP BY |{ wa-v }| ( 1 ) ).`},
    {name: "work area, then a DATA of the same name", message: "Variable name \"wa\" already defined", abap: `
ints = VALUE #( FOR GROUPS g OF wa IN tab GROUP BY wa-v ( 1 ) ).
DATA wa TYPE ty.`},
  ];
  const ints = "DATA ints TYPE STANDARD TABLE OF i WITH EMPTY KEY.";
  for (const {name, message, abap} of groupErrors) {
    it("FOR GROUPS, " + name, () => {
      const issues = runProgram(header + ints + abap);
      expect(issues.map(i => i.getMessage())).to.deep.equal([message]);
    });
  }

  const groupOk = [
    {name: "names reused with the same type", abap: `
ints = VALUE #( FOR GROUPS g OF wa IN tab GROUP BY wa-v ( g ) ).
ints = VALUE #( FOR GROUPS g OF wa IN tab GROUP BY wa-v ( g ) ).
ints = VALUE #( FOR GROUPS OF wa IN tab GROUP BY wa-k1 ( wa-v ) ).
ints = VALUE #( FOR wa IN tab ( wa-v ) ).`},
    {name: "structured keys with other component types", abap: `
ints = VALUE #( FOR GROUPS g OF wa IN tab GROUP BY ( k = wa-k1 c = GROUP SIZE ) ( g-c ) ).
ints = VALUE #( FOR GROUPS g OF wa IN tab GROUP BY ( k = wa-v c = GROUP SIZE ) ( g-c ) ).`},
    {name: "calculated keys with other lengths", abap: `
ints = VALUE #( FOR GROUPS g OF wa IN tab GROUP BY COND #( WHEN wa-v > 1 THEN 'a' ELSE 'b' ) ( 1 ) ).
ints = VALUE #( FOR GROUPS g OF wa IN tab GROUP BY COND #( WHEN wa-v > 1 THEN 'abc' ELSE 'b' ) ( 1 ) ).`},
    {name: "literals with other lengths", abap: `
ints = VALUE #( FOR GROUPS g OF wa IN tab GROUP BY 'a' ( 1 ) ).
ints = VALUE #( FOR GROUPS g OF wa IN tab GROUP BY 'abc' ( 1 ) ).`},
    {name: "substrings with other lengths", abap: `
ints = VALUE #( FOR GROUPS g OF wa IN tab GROUP BY wa-k1(1) ( 1 ) ).
ints = VALUE #( FOR GROUPS g OF wa IN tab GROUP BY wa-k1(2) ( 1 ) ).`},
  ];
  for (const {name, abap} of groupOk) {
    it("FOR GROUPS, " + name + ", ok", () => {
      const issues = runProgram(header + ints + abap);
      expect(issues.map(i => i.getMessage())).to.deep.equal([]);
    });
  }

  // ABAP is expected to compare a type without a name by its kind only, a named type has to be the same
  const unnamedOk = [
    {name: "text literals of other lengths", abap: `
x = COND #( LET h = 'ab' IN WHEN h = 'ab' THEN 1 ).
x = COND #( LET h = 'a' IN WHEN h = 'a' THEN 3 ).
x = COND #( LET h = 'abcd' IN WHEN h = 'a' THEN 3 ).`},
    {name: "a text literal, then a field of another length", abap: `
x = COND #( LET h = 'ab' IN WHEN h = 'ab' THEN 1 ).
x = COND #( LET h = c5 IN WHEN h = 'a' THEN 3 ).`},
    {name: "fields of other lengths and decimals", abap: `
x = COND #( LET a = n3 IN WHEN a = '1' THEN 1 ).
x = COND #( LET a = n5 IN WHEN a = '1' THEN 1 ).
x = COND #( LET b = x2 IN WHEN b = '1' THEN 1 ).
x = COND #( LET b = x4 IN WHEN b = '1' THEN 1 ).
x = COND #( LET d = p1 IN WHEN d = 1 THEN 1 ).
x = COND #( LET d = p2 IN WHEN d = 1 THEN 1 ).`},
  ];
  const unnamedErrors = [
    {name: "a text literal, then a string", message: "Variable h already defined with a different type", abap: `
x = COND #( LET h = 'ab' IN WHEN h = 'ab' THEN 1 ).
x = COND #( LET h = \`abcd\` IN WHEN h = 'a' THEN 3 ).`},
    {name: "a text literal, then a numeric text field", message: "Variable h already defined with a different type", abap: `
x = COND #( LET h = 'ab' IN WHEN h = 'ab' THEN 1 ).
x = COND #( LET h = n3 IN WHEN h = '1' THEN 3 ).`},
    {name: "named types of other lengths", message: "Variable q already defined with a different type", abap: `
x = COND #( LET q = CONV ty_c2( 'a' ) IN WHEN q = 'a' THEN 1 ).
x = COND #( LET q = CONV ty_c5( 'a' ) IN WHEN q = 'a' THEN 1 ).`},
    {name: "a text literal, then a named type", message: "Variable r already defined with a different type", abap: `
x = COND #( LET r = 'a' IN WHEN r = 'a' THEN 1 ).
x = COND #( LET r = CONV ty_c5( 'a' ) IN WHEN r = 'a' THEN 1 ).`},
  ];
  const unnamed = `
TYPES ty_c2 TYPE c LENGTH 2.
TYPES ty_c5 TYPE c LENGTH 5.
DATA x TYPE i.
DATA c5 TYPE c LENGTH 5.
DATA n3 TYPE n LENGTH 3.
DATA n5 TYPE n LENGTH 5.
DATA x2 TYPE x LENGTH 2.
DATA x4 TYPE x LENGTH 4.
DATA p1 TYPE p LENGTH 8 DECIMALS 2.
DATA p2 TYPE p LENGTH 10 DECIMALS 3.
`;
  for (const {name, abap} of unnamedOk) {
    it("LET, name reused with " + name + ", ok", () => {
      const issues = runProgram(unnamed + abap);
      expect(issues.map(i => i.getMessage())).to.deep.equal([]);
    });
  }
  for (const {name, message, abap} of unnamedErrors) {
    it("LET, name reused with " + name, () => {
      const issues = runProgram(unnamed + abap);
      expect(issues[0]?.getMessage()).to.equal(message);
    });
  }

  it("LET, a reused name keeps the type of its first declaration", () => {
    const filename = "zfoobar.prog.abap";
    const abap = unnamed + `
x = COND #( LET h = 'ab' IN WHEN h = 'ab' THEN 1 ).
DATA(y) = COND #( LET h = 'abcd' IN WHEN 1 = 1 THEN h ).`;
    expect(runProgram(abap).map(i => i.getMessage())).to.deep.equal([]);
    const reg = new Registry().addFile(new MemoryFile(filename, abap)).parse();
    const obj = reg.getFirstObject() as ABAPObject;
    const scope = new SyntaxLogic(reg, obj).run().spaghetti.lookupPosition(new Position(1, 1), filename);
    expect(scope?.findVariable("y")?.getType().toABAP()).to.equal("c LENGTH 2");
  });

  const forUnnamed = `
DATA c2 TYPE c LENGTH 2.
DATA c5 TYPE c LENGTH 5.
DATA t2 LIKE STANDARD TABLE OF c2 WITH EMPTY KEY.
DATA t5 LIKE STANDARD TABLE OF c5 WITH EMPTY KEY.
DATA ints TYPE STANDARD TABLE OF i WITH EMPTY KEY.
DATA strs TYPE string_table.
DATA x TYPE i.
`;
  const forKeeps = [
    {name: "FOR IN, then FOR IN", abap: `
ints = VALUE #( FOR m IN t2 ( 1 ) ).
strs = VALUE #( FOR m IN t5 ( |{ m }| ) ).`},
    {name: "FOR UNTIL, then FOR UNTIL", abap: `
strs = VALUE #( FOR m = 'ab' THEN 'zz' UNTIL m = 'zz' ( |{ m }| ) ).
strs = VALUE #( FOR m = 'abcd' THEN 'zz' UNTIL m = 'zz' ( |{ m }| ) ).`},
    {name: "LET, then FOR IN", abap: `
x = COND #( LET m = 'ab' IN WHEN m = 'a' THEN 1 ).
strs = VALUE #( FOR m IN t5 ( |{ m }| ) ).`},
    {name: "FOR IN, then LET", abap: `
ints = VALUE #( FOR m IN t2 ( 1 ) ).
strs = VALUE #( LET m = 'abcd' IN ( |{ m }| ) ).`},
    {name: "FOR GROUPS, then FOR GROUPS", abap: `
ints = VALUE #( FOR GROUPS m OF wa IN t2 GROUP BY wa ( 1 ) ).
strs = VALUE #( FOR GROUPS m OF wa IN t5 GROUP BY wa ( |{ m }| ) ).`},
  ];
  for (const {name, abap} of forKeeps) {
    it(name + ", a reused name keeps the type of its first declaration", () => {
      const filename = "zfoobar.prog.abap";
      const code = forUnnamed + abap;
      expect(runProgram(code).map(i => i.getMessage())).to.deep.equal([]);
      const reg = new Registry().addFile(new MemoryFile(filename, code)).parse();
      const obj = reg.getFirstObject() as ABAPObject;
      const rows = code.split("\n");
      const row = rows.length;
      const col = rows[row - 1].indexOf("|{ m }|") + 4;
      const scope = new SyntaxLogic(reg, obj).run().spaghetti.lookupPosition(new Position(row, col), filename);
      expect(scope?.findVariable("m")?.getType().toABAP()).to.equal("c LENGTH 2");
    });
  }

});
