import {expect} from "chai";
import {runProgram} from "./_syntax_utils";

const setup = `
TYPES: BEGIN OF ty,
         a TYPE i,
         b TYPE i,
       END OF ty.
TYPES standard_key TYPE STANDARD TABLE OF ty WITH DEFAULT KEY.
TYPES standard TYPE STANDARD TABLE OF ty WITH NON-UNIQUE KEY a WITH NON-UNIQUE SORTED KEY k COMPONENTS b.
TYPES sorted TYPE SORTED TABLE OF ty WITH UNIQUE KEY a WITH NON-UNIQUE SORTED KEY k COMPONENTS b.
TYPES hashed TYPE HASHED TABLE OF ty WITH UNIQUE KEY a WITH NON-UNIQUE SORTED KEY k COMPONENTS b.
TYPES standard_generic TYPE STANDARD TABLE OF ty.
TYPES sorted_generic TYPE SORTED TABLE OF ty.
TYPES hashed_generic TYPE HASHED TABLE OF ty.
DATA wa TYPE ty.
`;

function run(abap: string): string[] {
  return runProgram(setup + abap).map(i => i.getMessage());
}

const sort = "SORT tab.";
const readIndex = "READ TABLE tab INDEX 1.";
const append = "APPEND wa TO tab.";
const insertIndex = "INSERT wa INTO tab INDEX 1.";
const insert = "INSERT TABLE tab.";
const secondaryKey = "LOOP AT tab TRANSPORTING NO FIELDS USING KEY k WHERE b = 1. ENDLOOP.";
const headerLine = "CLEAR tab-a. wa = tab. tab = wa.";
const body = "other = tab[]. tab[] = other.";

// the statements which are possible and not possible for the table with a header line
const tables: {[name: string]: {ok: string[], error: string[]}} = {
  "standard_key": {ok: [sort, readIndex, append, insertIndex, insert, headerLine, body], error: [secondaryKey]},
  "standard": {ok: [sort, readIndex, append, insertIndex, insert, secondaryKey, headerLine, body], error: []},
  "sorted": {ok: [readIndex, append, insertIndex, insert, secondaryKey, headerLine, body], error: [sort]},
  "hashed": {ok: [sort, insert, secondaryKey, headerLine, body], error: [readIndex, append, insertIndex]},
};

const declarations: {[name: string]: (type: string) => string} = {
  "DATA TYPE": type => `DATA tab TYPE ${type} WITH HEADER LINE.`,
  "DATA LIKE": () => `DATA tab LIKE other WITH HEADER LINE.`,
  "DATA LIKE []": () => `DATA tab LIKE other[] WITH HEADER LINE.`,
  "DATA LIKE [] of a table with a header line": type => `DATA header TYPE ${type} WITH HEADER LINE.
DATA tab LIKE header[] WITH HEADER LINE.`,
  "DATA LIKE a component": type => `DATA: BEGIN OF struc, comp TYPE ${type}, END OF struc.
DATA tab LIKE struc-comp WITH HEADER LINE.`,
  "STATICS TYPE": type => `STATICS tab TYPE ${type} WITH HEADER LINE.`,
};

describe("syntax, WITH HEADER LINE behind a table type keeps the table kind and the keys", () => {
  for (const [name, declare] of Object.entries(declarations)) {
    for (const [type, {ok, error}] of Object.entries(tables)) {
      const code = (statement: string) => `FORM foo.
DATA other TYPE ${type}.
${declare(type)}
${statement}
ENDFORM.`;

      for (const statement of ok) {
        it(`ok, ${name}, ${type}, ${statement}`, () => {
          expect(run(code(statement))).to.deep.equal([]);
        });
      }

      for (const statement of error) {
        it(`error, ${name}, ${type}, ${statement}`, () => {
          expect(run(code(statement)).length).to.equal(1);
        });
      }
    }
  }

  it("ok, a standard table type without a key gets the default key", () => {
    expect(run(`DATA tab TYPE standard_generic WITH HEADER LINE.
APPEND tab.
SORT tab.`)).to.deep.equal([]);
  });

  for (const type of ["sorted_generic", "hashed_generic"]) {
    it(`error, DATA TYPE ${type}`, () => {
      expect(run(`DATA tab TYPE ${type} WITH HEADER LINE.`)).to.deep.equal(["DATA definition cannot be generic, tab"]);
    });

    it(`error, STATICS TYPE ${type}`, () => {
      expect(run(`FORM foo.
  STATICS tab TYPE ${type} WITH HEADER LINE.
ENDFORM.`)).to.deep.equal(["STATICS definition cannot be generic, tab"]);
    });
  }

  it("ok, a void row", () => {
    expect(run(`TYPES tt TYPE SORTED TABLE OF voided WITH UNIQUE KEY a.
DATA tab TYPE tt WITH HEADER LINE.
READ TABLE tab INDEX 1.`)).to.deep.equal([]);
  });
});
