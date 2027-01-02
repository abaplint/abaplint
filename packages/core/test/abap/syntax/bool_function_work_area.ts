import {expect} from "chai";
import {runProgram} from "./_syntax_utils";

describe("syntax.ts, boolc( ) and xsdbool( ) as the work area of APPEND and INSERT", () => {
  const program = (type: string, statement: string): string => `
TYPES c1 TYPE c LENGTH 1.
TYPES c4 TYPE c LENGTH 4.
TYPES n1 TYPE n LENGTH 1.
TYPES n4 TYPE n LENGTH 4.
TYPES x1 TYPE x LENGTH 1.
TYPES: BEGIN OF ty_s,
         a TYPE c LENGTH 1,
         b TYPE c LENGTH 2,
       END OF ty_s.
TYPES: BEGIN OF ty_s1,
         a TYPE c LENGTH 1,
       END OF ty_s1.
TYPES: BEGIN OF ty_deep,
         a TYPE string,
       END OF ty_deep.
TYPES generic TYPE STANDARD TABLE OF c WITH DEFAULT KEY.
TYPES generic_n TYPE STANDARD TABLE OF n WITH DEFAULT KEY.
DATA i TYPE i.
DATA s TYPE string.
DATA flag TYPE c1.
DATA tab TYPE STANDARD TABLE OF ${type} WITH DEFAULT KEY.
DATA hashed TYPE HASHED TABLE OF ${type} WITH UNIQUE KEY table_line.
DATA header TYPE STANDARD TABLE OF ${type} WITH DEFAULT KEY WITH HEADER LINE.
FIELD-SYMBOLS <any> TYPE any.
FIELD-SYMBOLS <table> TYPE ANY TABLE.
FIELD-SYMBOLS <standard> TYPE STANDARD TABLE.
FIELD-SYMBOLS <generic> TYPE generic.
FIELD-SYMBOLS <generic_n> TYPE generic_n.

START-OF-SELECTION.
  ${statement}`;

  const expectError = (type: string, statement: string, message: string) => {
    const issues = runProgram(program(type, statement));
    expect(issues.length).to.equal(1, issues.map(i => i.getMessage()).join(", "));
    expect(issues[0].getMessage()).to.contain(message);
  };

  const expectOk = (type: string, statement: string) => {
    const issues = runProgram(program(type, statement));
    expect(issues.length).to.equal(0, issues[0]?.getMessage());
  };

  const converting = (func: string) => [
    `APPEND ${func}( i = 1 ) TO tab.`,
    `APPEND ${func}( i = 1 ) TO tab ASSIGNING FIELD-SYMBOL(<row>).`,
    `INSERT ${func}( i = 1 ) INTO tab INDEX 1.`,
    `LOOP AT tab TRANSPORTING NO FIELDS WHERE table_line IS INITIAL.
      INSERT ${func}( i = 1 ) INTO tab.
    ENDLOOP.`,
  ];
  const byKey = (func: string) => [
    `INSERT ${func}( i = 1 ) INTO TABLE tab.`,
    `INSERT ${func}( i = 1 ) INTO TABLE hashed.`,
    `INSERT ${func}( i = 1 ) INTO TABLE header.`,
    `INSERT ${func}( i = 1 ) INTO TABLE tab REFERENCE INTO DATA(ref).`,
  ];

  describe("APPEND and INSERT ... INDEX convert to an elementary or flat row", () => {
    for (const type of ["string", "c1", "c4", "n1", "n4", "d", "t", "i", "int8", "f", "decfloat34", "x1", "xstring", "ty_s", "ty_s1"]) {
      for (const statement of [`APPEND xsdbool( i = 1 ) TO tab.`, `APPEND boolc( i = 1 ) TO tab.`,
        `INSERT xsdbool( i = 1 ) INTO tab INDEX 1.`, `INSERT boolc( i = 1 ) INTO tab INDEX 1.`]) {
        it(type + ", " + statement, () => expectOk(type, statement));
      }
    }
    for (const statement of [...converting("xsdbool"), ...converting("boolc")]) {
      it("string, " + statement, () => expectOk("string", statement));
    }
  });

  describe("not to a reference or a structure with a string", () => {
    for (const type of ["ty_deep", "REF TO data", "REF TO object"]) {
      for (const func of ["xsdbool", "boolc"]) {
        it(`${type}, APPEND ${func}`, () => expectError(type, `APPEND ${func}( i = 1 ) TO tab.`, "Incompatible types"));
        it(`${type}, INSERT ${func}`, () => expectError(type, `INSERT ${func}( i = 1 ) INTO tab INDEX 1.`, "Types not compatible"));
      }
    }
  });

  describe("INSERT ... INTO TABLE needs a fitting row type", () => {
    for (const statement of byKey("xsdbool")) {
      it("string, " + statement, () => expectOk("string", statement));
      it("c LENGTH 1, " + statement, () => expectOk("c1", statement));
      it("abap_bool, " + statement, () => expectOk("abap_bool", statement));
      it("c LENGTH 4, " + statement, () => expectError("c4", statement, "Types not compatible"));
    }
    for (const statement of byKey("boolc")) {
      it("string, " + statement, () => expectOk("string", statement));
      it("c LENGTH 1, " + statement, () => expectError("c1", statement, "Types not compatible"));
    }
    for (const type of ["n1", "n4", "d", "t", "i", "int8", "f", "decfloat34", "x1", "xstring", "utclong", "ty_s", "ty_s1", "ty_deep", "REF TO data"]) {
      for (const func of ["xsdbool", "boolc"]) {
        it(`${type}, ${func}`, () => expectError(type, `INSERT ${func}( i = 1 ) INTO TABLE tab.`, "Types not compatible"));
      }
    }
  });

  describe("generic tables", () => {
    const ok = [
      `INSERT xsdbool( i = 1 ) INTO TABLE <any>.`,
      `INSERT xsdbool( i = 1 ) INTO TABLE <table>.`,
      `INSERT boolc( i = 1 ) INTO TABLE <table>.`,
      `APPEND xsdbool( i = 1 ) TO <standard>.`,
      `APPEND boolc( i = 1 ) TO <standard>.`,
      `INSERT xsdbool( i = 1 ) INTO TABLE <generic>.`,
      `APPEND boolc( i = 1 ) TO <generic>.`,
      `APPEND xsdbool( i = 1 ) TO <generic_n>.`,
    ];
    for (const statement of ok) {
      it(statement, () => expectOk("c1", statement));
    }
    const errors = [
      `INSERT boolc( i = 1 ) INTO TABLE <generic>.`,
      `INSERT xsdbool( i = 1 ) INTO TABLE <generic_n>.`,
      `INSERT boolc( i = 1 ) INTO TABLE <generic_n>.`,
    ];
    for (const statement of errors) {
      it(statement, () => expectError("c1", statement, "Types not compatible"));
    }
  });

  describe("the logical expression", () => {
    const ok = [
      `APPEND xsdbool( i = 1 AND s = 'A' ) TO tab.`,
      `APPEND XSDBOOL( NOT i = 1 ) TO tab.`,
      `APPEND xsdbool( s IS INITIAL ) TO tab.`,
      `APPEND xsdbool( line_exists( tab[ 1 ] ) ) TO tab.`,
      `INSERT xsdbool( contains( val = s sub = s ) ) INTO TABLE tab.`,
    ];
    for (const statement of ok) {
      it(statement, () => expectOk("c1", statement));
    }
    const unknown = [
      `APPEND xsdbool( nope = 1 ) TO tab.`,
      `APPEND boolc( nope = 1 ) TO tab.`,
      `INSERT xsdbool( nope = 1 ) INTO TABLE tab.`,
      `INSERT boolc( nope = 1 ) INTO tab INDEX 1.`,
    ];
    for (const statement of unknown) {
      it(statement, () => expectError("c1", statement, "nope"));
    }
  });

  describe("unchanged", () => {
    it("a field of type c LENGTH 1", () => expectError("string", `INSERT flag INTO TABLE tab.`, "Types not compatible"));
    it("a string expression, APPEND", () => expectOk("string", `APPEND xsdbool( i = 1 ) && s TO tab.`));
    it("a string expression, INSERT", () => expectOk("string", `INSERT boolc( i = 1 ) && s INTO TABLE tab.`));
    it("a functional method and a built-in function", () => expectOk("i", `APPEND strlen( s ) TO tab.\n  APPEND i + 1 TO tab.`));
  });
});
