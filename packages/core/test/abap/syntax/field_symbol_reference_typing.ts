import {expect} from "chai";
import {runProgram} from "./_syntax_utils";

// a field symbol or a data reference with a complete type takes only data objects of a type that fits it
const header = `
TYPES c2 TYPE c LENGTH 2.
TYPES: BEGIN OF r,
         k TYPE c LENGTH 3,
         n TYPE i,
       END OF r,
       BEGIN OF r2,
         k TYPE c LENGTH 3,
         n TYPE i,
       END OF r2,
       BEGIN OF rx,
         a TYPE c LENGTH 3,
         b TYPE i,
       END OF rx,
       BEGIN OF r4,
         k TYPE c LENGTH 4,
         n TYPE i,
       END OF r4.
TYPES r3 TYPE r.
DATA c3 TYPE c LENGTH 3.
DATA iv TYPE i.
DATA w TYPE r.
DATA wl LIKE w.
DATA: BEGIN OF cs,
        a TYPE c LENGTH 1,
        b TYPE c LENGTH 2,
      END OF cs.
DATA tr TYPE STANDARD TABLE OF r WITH DEFAULT KEY.
DATA ts TYPE SORTED TABLE OF r WITH UNIQUE KEY k.
DATA ti TYPE STANDARD TABLE OF i WITH EMPTY KEY.
DATA itab TYPE STANDARD TABLE OF r WITH HEADER LINE.
FIELD-SYMBOLS <f> TYPE i.
FIELD-SYMBOLS <g> TYPE c2.
FIELD-SYMBOLS <c> TYPE c.
FIELD-SYMBOLS <x> TYPE x.
FIELD-SYMBOLS <any> TYPE any.
FIELD-SYMBOLS <ss> TYPE r.
FIELD-SYMBOLS <s2> TYPE r2.
FIELD-SYMBOLS <rx> TYPE rx.
FIELD-SYMBOLS <r4> TYPE r4.
DATA d TYPE REF TO i.
DATA e TYPE REF TO int8.
DATA dc TYPE REF TO c2.
DATA dr TYPE REF TO r.
DATA dr3 TYPE REF TO r3.
DATA drx TYPE REF TO rx.
DATA dref TYPE REF TO data.
`;

function expectReported(code: string, text: string) {
  const issues = runProgram(header + code);
  expect(issues.length).to.equal(1, issues.map(i => i.getMessage()).join(", "));
  expect(issues[0].getMessage()).to.contain(text);
}

function expectOk(code: string) {
  const issues = runProgram(header + code);
  expect(issues[0]?.getMessage()).to.equal(undefined);
}

describe("syntax.ts, the type of a field symbol with a complete type", () => {
  const fieldSymbol = "of field symbol";

  it("ASSIGN, c LENGTH 3 to i", () => {
    expectReported(`ASSIGN c3 TO <f>.`, fieldSymbol);
  });

  it("ASSIGN, a table expression, i to c LENGTH 2", () => {
    expectReported(`ASSIGN ti[ 2 ] TO <g>.`, fieldSymbol);
  });

  it("ASSIGN, a flat character-like structure to c LENGTH 2", () => {
    expectReported(`ASSIGN cs TO <g>.`, fieldSymbol);
  });

  it("ASSIGN, elementary to a structure", () => {
    expectReported(`ASSIGN iv TO <ss>.`, fieldSymbol);
  });

  it("ASSIGN, a structure with other component types", () => {
    expectReported(`ASSIGN w TO <r4>.`, fieldSymbol);
  });

  it("LOOP, READ TABLE, INSERT, MODIFY, APPEND and COLLECT, a structured row to i", () => {
    expectReported(`LOOP AT tr ASSIGNING <f>. ENDLOOP.`, fieldSymbol);
    expectReported(`READ TABLE tr ASSIGNING <f> INDEX 1.`, fieldSymbol);
    expectReported(`INSERT w INTO TABLE tr ASSIGNING <f>.`, fieldSymbol);
    expectReported(`MODIFY tr FROM w INDEX 1 ASSIGNING <f>.`, fieldSymbol);
    expectReported(`APPEND INITIAL LINE TO tr ASSIGNING <f>.`, fieldSymbol);
    expectReported(`COLLECT w INTO ts ASSIGNING <f>.`, fieldSymbol);
  });

  it("ok, the same type", () => {
    expectOk(`ASSIGN iv TO <f>.
LOOP AT ti ASSIGNING <f>. ENDLOOP.
LOOP AT tr ASSIGNING <ss>. ENDLOOP.
INSERT w INTO TABLE tr ASSIGNING <ss>.`);
  });

  it("ok, a structure of another type with the same components, the names do not matter", () => {
    expectOk(`ASSIGN w TO <s2>.
ASSIGN w TO <rx>.
LOOP AT tr ASSIGNING <s2>. ENDLOOP.`);
  });

  it("ok, generic field symbols, also TYPE c without a length", () => {
    expectOk(`ASSIGN c3 TO <c>.
ASSIGN c3 TO <any>.
ASSIGN <c> TO <g>.
LOOP AT tr ASSIGNING <any>. ENDLOOP.`);
  });

  it("ok, CASTING and dynamic names", () => {
    expectOk(`ASSIGN w TO <f> CASTING.
ASSIGN ('C3') TO <f>.
ASSIGN COMPONENT 'K' OF STRUCTURE w TO <f>.`);
  });

  for (const fs of ["<x>", "<c>", "<f>", "<r4>"]) {
    it("LOOP, READ TABLE and APPEND, a structured row to " + fs + ", only ok with CASTING", () => {
      expectOk(`LOOP AT tr ASSIGNING ${fs} CASTING. ENDLOOP.`);
      expectOk(`READ TABLE tr INDEX 1 ASSIGNING ${fs} CASTING.`);
      expectOk(`READ TABLE tr ASSIGNING ${fs} INDEX 1 CASTING.`);
      expectOk(`APPEND w TO tr ASSIGNING ${fs} CASTING.`);
      expectOk(`APPEND INITIAL LINE TO tr ASSIGNING ${fs} CASTING.`);
      expectReported(`LOOP AT tr ASSIGNING ${fs}. ENDLOOP.`, fieldSymbol);
      expectReported(`READ TABLE tr INDEX 1 ASSIGNING ${fs}.`, fieldSymbol);
      expectReported(`APPEND w TO tr ASSIGNING ${fs}.`, fieldSymbol);
    });
  }

  it("LOOP and READ TABLE, a variable or component named casting is not the addition", () => {
    const casting = `
TYPES: BEGIN OF rc,
         casting TYPE i,
       END OF rc.
DATA casting TYPE STANDARD TABLE OF rc WITH DEFAULT KEY.
`;
    expectReported(casting + `LOOP AT casting ASSIGNING <x> WHERE casting = 1. ENDLOOP.`, fieldSymbol);
    expectReported(casting + `READ TABLE casting ASSIGNING <x> WITH KEY casting = 1.`, fieldSymbol);
  });

  it("ok, a table with header line stands for its header line", () => {
    expectOk(`ASSIGN itab TO <ss>.
LOOP AT itab ASSIGNING <ss>. ENDLOOP.`);
  });
});

describe("syntax.ts, the type of a data reference with a complete type", () => {
  const reference = "of data reference";

  it("REF TO i to REF TO int8", () => {
    expectReported(`e = d.`, reference);
  });

  it("REF #( ), c LENGTH 3 to REF TO i", () => {
    expectReported(`d = REF #( c3 ).`, "of REF #( )");
  });

  it("REF #( ), a table expression, i to REF TO c LENGTH 2", () => {
    expectReported(`dc = REF #( ti[ 2 ] ).`, "of REF #( )");
  });

  it("GET REFERENCE, c LENGTH 3 to REF TO i", () => {
    expectReported(`GET REFERENCE OF c3 INTO d.`, reference);
  });

  it("REF TO r to REF TO rx, other component names", () => {
    expectReported(`drx = dr.`, reference);
  });

  it("REFERENCE INTO of READ TABLE, LOOP, INSERT, MODIFY and APPEND, a structured row to REF TO i", () => {
    expectReported(`READ TABLE tr REFERENCE INTO d INDEX 1.`, reference);
    expectReported(`LOOP AT tr REFERENCE INTO d. ENDLOOP.`, reference);
    expectReported(`INSERT w INTO TABLE tr REFERENCE INTO d.`, reference);
    expectReported(`MODIFY TABLE tr FROM w REFERENCE INTO d.`, reference);
    expectReported(`APPEND w TO tr REFERENCE INTO d.`, reference);
  });

  it("ok, the same type, also by LIKE or a type defined as another type", () => {
    expectOk(`d = REF #( iv ).
GET REFERENCE OF iv INTO d.
dr = REF #( wl ).
dr3 = dr.
LOOP AT tr REFERENCE INTO dr. ENDLOOP.
READ TABLE ti REFERENCE INTO d INDEX 1.`);
  });

  it("ok, REF TO data, a down cast and a generic operand", () => {
    expectOk(`dref = d.
d ?= dref.
d = REF #( <any> ).
GET REFERENCE OF c3 INTO dref.`);
  });

  it("ok, a table with header line stands for its header line", () => {
    expectOk(`GET REFERENCE OF itab INTO dr.`);
  });
});
