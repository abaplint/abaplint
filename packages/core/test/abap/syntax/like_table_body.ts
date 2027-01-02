import {expect} from "chai";
import {runProgram} from "./_syntax_utils";

const setup = `
TYPES: BEGIN OF ty,
         a TYPE i,
         b TYPE i,
       END OF ty.
TYPES sorted_generic TYPE SORTED TABLE OF ty.
DATA standard TYPE STANDARD TABLE OF ty WITH NON-UNIQUE KEY a WITH NON-UNIQUE SORTED KEY k COMPONENTS b.
DATA sorted TYPE SORTED TABLE OF ty WITH UNIQUE KEY a WITH NON-UNIQUE SORTED KEY k COMPONENTS b.
DATA hashed TYPE HASHED TABLE OF ty WITH UNIQUE KEY a WITH NON-UNIQUE SORTED KEY k COMPONENTS b.
DATA sorted_header TYPE SORTED TABLE OF ty WITH UNIQUE KEY a WITH HEADER LINE.
DATA hashed_header TYPE HASHED TABLE OF ty WITH UNIQUE KEY a WITH HEADER LINE.
DATA occurs_header TYPE ty OCCURS 0 WITH HEADER LINE.
DATA: BEGIN OF struc,
        tab LIKE hashed,
      END OF struc.
`;

function run(abap: string): string[] {
  return runProgram(setup + abap).map(i => i.getMessage());
}

const sort = "SORT tab.";
const readIndex = "READ TABLE tab INDEX 1 TRANSPORTING NO FIELDS.";
const append = "APPEND INITIAL LINE TO tab.";
const insert = "INSERT INITIAL LINE INTO TABLE tab.";
const tableKey = "READ TABLE tab WITH TABLE KEY a = 1 TRANSPORTING NO FIELDS.";
const secondaryKey = "LOOP AT tab TRANSPORTING NO FIELDS USING KEY k WHERE b = 1. ENDLOOP.";
const headerField = "CLEAR tab-a.";

// the statements which are possible and not possible for the table behind LIKE
const tables: {[name: string]: {ok: string[], error: string[]}} = {
  "standard[]": {ok: [sort, readIndex, append, insert, tableKey, secondaryKey], error: [headerField]},
  "sorted[]": {ok: [readIndex, append, insert, tableKey, secondaryKey], error: [sort, headerField]},
  "hashed[]": {ok: [sort, insert, tableKey, secondaryKey], error: [readIndex, append, headerField]},
  "sorted_header[]": {ok: [readIndex, append, insert, tableKey], error: [sort, secondaryKey, headerField]},
  "hashed_header[]": {ok: [sort, insert, tableKey], error: [readIndex, append, secondaryKey, headerField]},
  "occurs_header[]": {ok: [sort, readIndex, append, insert], error: [secondaryKey, headerField]},
  "struc-tab[]": {ok: [sort, insert, tableKey, secondaryKey], error: [readIndex, append, headerField]},
};

const declarations: {[name: string]: (like: string, statement: string) => string} = {
  "DATA": (like, statement) => `DATA tab LIKE ${like}.\n${statement}`,
  "TYPES": (like, statement) => `TYPES tt LIKE ${like}.\nDATA tab TYPE tt.\n${statement}`,
  "FIELD-SYMBOLS": (like, statement) => `FIELD-SYMBOLS <tab> LIKE ${like}.\n${statement.replace(/\btab\b/, "<tab>")}`,
  "STATICS": (like, statement) => `FORM foo.\nSTATICS tab LIKE ${like}.\n${statement}\nENDFORM.`,
};

describe("syntax, LIKE the body of a table, tab[]", () => {
  for (const [name, declare] of Object.entries(declarations)) {
    for (const [like, {ok, error}] of Object.entries(tables)) {
      for (const statement of ok) {
        it(`ok, ${name} LIKE ${like}, ${statement}`, () => {
          expect(run(declare(like, statement))).to.deep.equal([]);
        });
      }

      for (const statement of error) {
        it(`error, ${name} LIKE ${like}, ${statement}`, () => {
          expect(run(declare(like, statement)).length).to.equal(1);
        });
      }
    }
  }

  it("ok, the tables are compatible", () => {
    expect(run(`DATA tab LIKE hashed_header[].
tab = hashed_header[].
hashed_header[] = tab.`)).to.deep.equal([]);
  });

  it("ok, LIKE LINE OF and LIKE REF TO", () => {
    expect(run(`DATA row LIKE LINE OF hashed_header[].
CLEAR row-a.
DATA ref LIKE REF TO sorted[].
READ TABLE ref->* INDEX 1 TRANSPORTING NO FIELDS.`)).to.deep.equal([]);
  });

  it("error, LIKE REF TO keeps the table kind", () => {
    expect(run(`DATA ref LIKE REF TO sorted[].
SORT ref->*.`).length).to.equal(1);
  });

  for (const type of ["SORTED TABLE", "sorted_generic"]) {
    it(`error, SORT, field symbol LIKE a parameter TYPE ${type}`, () => {
      expect(run(`FORM foo USING q TYPE ${type}.
  FIELD-SYMBOLS <tab> LIKE q[].
  SORT <tab>.
ENDFORM.`).length).to.equal(1);
    });

    it(`error, DATA LIKE a parameter TYPE ${type}`, () => {
      expect(run(`FORM foo USING q TYPE ${type}.
  DATA tab LIKE q[].
ENDFORM.`)).to.deep.equal(["DATA definition cannot be generic, tab"]);
    });
  }

  it("error, READ INDEX, field symbol LIKE a parameter TYPE HASHED TABLE", () => {
    expect(run(`FORM foo USING q TYPE HASHED TABLE.
  FIELD-SYMBOLS <tab> LIKE q[].
  READ TABLE <tab> INDEX 1 TRANSPORTING NO FIELDS.
ENDFORM.`).length).to.equal(1);
  });
});
