import {expect} from "chai";
import {runProgram} from "./_syntax_utils";

const setup = `
TYPES: BEGIN OF ty,
         a TYPE i,
         b TYPE i,
         c TYPE c LENGTH 3,
       END OF ty.
TYPES no_key TYPE STANDARD TABLE OF ty.
TYPES no_key_k TYPE STANDARD TABLE OF ty WITH NON-UNIQUE SORTED KEY k COMPONENTS b.
TYPES no_key_k_k2 TYPE STANDARD TABLE OF ty WITH NON-UNIQUE SORTED KEY k COMPONENTS b WITH NON-UNIQUE SORTED KEY k2 COMPONENTS a.
TYPES empty_key TYPE STANDARD TABLE OF ty WITH EMPTY KEY.
TYPES default_key TYPE STANDARD TABLE OF ty WITH DEFAULT KEY.
TYPES user_key TYPE STANDARD TABLE OF ty WITH NON-UNIQUE KEY a.
TYPES empty_k TYPE STANDARD TABLE OF ty WITH EMPTY KEY WITH NON-UNIQUE SORTED KEY k COMPONENTS b.
TYPES default_k TYPE STANDARD TABLE OF ty WITH DEFAULT KEY WITH NON-UNIQUE SORTED KEY k COMPONENTS b.
TYPES user_k TYPE STANDARD TABLE OF ty WITH NON-UNIQUE KEY a WITH NON-UNIQUE SORTED KEY k COMPONENTS b.
TYPES empty_k_other TYPE STANDARD TABLE OF ty WITH EMPTY KEY WITH NON-UNIQUE SORTED KEY k COMPONENTS a.
TYPES empty_k_more TYPE STANDARD TABLE OF ty WITH EMPTY KEY WITH NON-UNIQUE SORTED KEY k COMPONENTS b a.
TYPES empty_k_unique TYPE STANDARD TABLE OF ty WITH EMPTY KEY WITH UNIQUE SORTED KEY k COMPONENTS b.
TYPES empty_k_hashed TYPE STANDARD TABLE OF ty WITH EMPTY KEY WITH UNIQUE HASHED KEY k COMPONENTS b.
TYPES empty_k_alias TYPE STANDARD TABLE OF ty WITH EMPTY KEY WITH NON-UNIQUE SORTED KEY k ALIAS z COMPONENTS b.
TYPES empty_k2 TYPE STANDARD TABLE OF ty WITH EMPTY KEY WITH NON-UNIQUE SORTED KEY k2 COMPONENTS a.
TYPES empty_k_k2 TYPE STANDARD TABLE OF ty WITH EMPTY KEY
  WITH NON-UNIQUE SORTED KEY k COMPONENTS b WITH NON-UNIQUE SORTED KEY k2 COMPONENTS a.
TYPES empty_k2_k TYPE STANDARD TABLE OF ty WITH EMPTY KEY
  WITH NON-UNIQUE SORTED KEY k2 COMPONENTS a WITH NON-UNIQUE SORTED KEY k COMPONENTS b.
TYPES other_row TYPE STANDARD TABLE OF i WITH EMPTY KEY.
TYPES sorted TYPE SORTED TABLE OF ty WITH NON-UNIQUE KEY a.
`;

const withK = ["empty_k", "default_k", "user_k", "empty_k_k2", "empty_k2_k"];
const withK2 = ["empty_k_k2", "empty_k2_k"];
const all = [
  "empty_key", "default_key", "user_key", ...withK, "empty_k_other", "empty_k_more", "empty_k_unique",
  "empty_k_hashed", "empty_k_alias", "empty_k2",
];

const formals: {[type: string]: string[]} = {
  "no_key": all,
  "no_key_k": withK,
  "no_key_k_k2": withK2,
};

function run(abap: string): string[] {
  return runProgram(setup + abap).map(i => i.getMessage());
}

function method(kind: string, type: string, call: string): string {
  return `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS run ${kind} TYPE ${type}.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD run.
  ENDMETHOD.
ENDCLASS.
START-OF-SELECTION.
  ${call}`;
}

const PERFORM = "PERFORM parameter type not compatible, p";
const METHOD = "Method parameter type not compatible";

const calls: {[name: string]: {code: (formal: string) => string, message: string}} = {
  "USING": {code: f => `PERFORM foo USING d.\nFORM foo USING p TYPE ${f}.\nENDFORM.`, message: PERFORM},
  "USING VALUE": {code: f => `PERFORM foo USING d.\nFORM foo USING VALUE(p) TYPE ${f}.\nENDFORM.`, message: PERFORM},
  "CHANGING": {code: f => `PERFORM foo CHANGING d.\nFORM foo CHANGING p TYPE ${f}.\nENDFORM.`, message: PERFORM},
  "TABLES": {code: f => `PERFORM foo TABLES d.\nFORM foo TABLES p TYPE ${f}.\nENDFORM.`, message: PERFORM},
  "IMPORTING": {code: f => method("IMPORTING p", f, "lcl=>run( d )."), message: METHOD},
  "IMPORTING VALUE": {code: f => method("IMPORTING VALUE(p)", f, "lcl=>run( d )."), message: METHOD},
};

describe("syntax, a standard table type without a primary key takes tables with any primary key", () => {
  for (const [name, {code, message}] of Object.entries(calls)) {
    for (const [formal, fits] of Object.entries(formals)) {
      for (const actual of [...all, "other_row", "sorted"]) {
        const ok = fits.includes(actual);
        // the table kind is not checked for TABLES
        if (name === "TABLES" && actual === "sorted") {
          continue;
        }
        it(`${ok ? "ok" : "error"}, ${name}, ${actual} for ${formal}`, () => {
          const issues = run(`DATA d TYPE ${actual}.\n${code(formal)}`);
          expect(issues).to.deep.equal(ok ? [] : [message]);
        });
      }
    }
  }

  const ok: {[name: string]: string} = {
    "EXPORTING": `DATA d TYPE empty_key.\n${method("EXPORTING p", "no_key", "lcl=>run( IMPORTING p = d ).")}`,
    "CHANGING of a method": `DATA d TYPE empty_key.\n${method("CHANGING p", "no_key", "lcl=>run( CHANGING p = d ).")}`,
    "VALUE": method("IMPORTING p", "no_key", "lcl=>run( VALUE empty_key( ) )."),
    "VALUE #( )": method("IMPORTING p", "no_key_k", "lcl=>run( VALUE #( ) )."),
    "inline declaration": `DATA(x) = VALUE empty_key( ).
PERFORM foo USING x.
FORM foo USING p TYPE no_key.
ENDFORM.`,
    "header line": `DATA h TYPE empty_key WITH HEADER LINE.
PERFORM foo TABLES h.
PERFORM bar USING h[].
FORM foo TABLES p TYPE no_key.
ENDFORM.
FORM bar USING p TYPE no_key.
ENDFORM.`,
    "a generic parameter passed on": `
FORM foo USING p TYPE no_key.
  PERFORM foo USING p.
  PERFORM bar USING p.
  PERFORM empty USING p.
ENDFORM.
FORM bar USING p TYPE no_key_k.
  PERFORM foo USING p.
  PERFORM bar USING p.
ENDFORM.
FORM empty USING p TYPE empty_key.
ENDFORM.`,
    "a generic field symbol": `FIELD-SYMBOLS <fs> TYPE no_key.
PERFORM foo USING <fs>.
FORM foo USING p TYPE no_key_k.
ENDFORM.`,
  };
  for (const [name, code] of Object.entries(ok)) {
    it(`ok, ${name}`, () => {
      expect(run(code)).to.deep.equal([]);
    });
  }

  it("error, a generic parameter passed on, the secondary key has other components", () => {
    expect(run(`TYPES no_key_k_other TYPE STANDARD TABLE OF ty WITH NON-UNIQUE SORTED KEY k COMPONENTS a.
FORM foo USING p TYPE no_key_k_other.
  PERFORM bar USING p.
ENDFORM.
FORM bar USING p TYPE no_key_k.
ENDFORM.`)).to.deep.equal([PERFORM]);
  });

  it("error, DATA with a type without a key has the default key", () => {
    expect(run(`DATA g TYPE no_key.
DATA d TYPE empty_key.
PERFORM foo USING d.
FORM foo USING p LIKE g.
ENDFORM.`)).to.deep.equal([PERFORM]);
  });

  it("error, a component with a type without a key has the default key", () => {
    expect(run(`DATA: BEGIN OF s1, t TYPE no_key, END OF s1.
DATA: BEGIN OF s2, t TYPE empty_key, END OF s2.
PERFORM foo USING s2.
FORM foo USING p LIKE s1.
ENDFORM.`)).to.deep.equal([PERFORM]);
  });

  it("error, the empty key for the default key", () => {
    expect(run(`DATA d TYPE empty_key.
PERFORM foo USING d.
FORM foo USING p TYPE default_key.
ENDFORM.`)).to.deep.equal([PERFORM]);
  });
});
