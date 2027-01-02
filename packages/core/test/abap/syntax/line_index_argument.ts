import {expect} from "chai";
import {runProgram} from "./_syntax_utils";

const declarations = `
TYPES: BEGIN OF ty_row,
         a     TYPE i,
         b     TYPE i,
         index TYPE i,
       END OF ty_row.
TYPES ty_rows TYPE STANDARD TABLE OF ty_row WITH NON-UNIQUE KEY a WITH NON-UNIQUE SORTED KEY k COMPONENTS b.
TYPES: BEGIN OF ty_deep,
         rows TYPE ty_rows,
       END OF ty_deep.
DATA deep TYPE STANDARD TABLE OF ty_deep WITH EMPTY KEY.
DATA itab TYPE STANDARD TABLE OF i WITH EMPTY KEY.
DATA rows TYPE ty_rows.
DATA i TYPE i.
DATA r TYPE string.
`;

describe("syntax.ts, line_index( ) of an index read", () => {
  const invalid = [
    `i = line_index( itab[ 1 ] ).`,
    `i = line_index( itab[ i ] ).`,
    `i = line_index( itab[ lines( itab ) ] ).`,
    `i = line_index( rows[ KEY k INDEX 1 ] ).`,
    `i = line_index( rows[ KEY k INDEX i ] ).`,
    `i = line_index( deep[ 1 ]-rows[ 1 ] ).`,
    `i = line_index( deep[ 1 ]-rows[ KEY k INDEX 1 ] ).`,
    `r = |{ line_index( itab[ 1 ] ) }|.`,
  ];

  for (const code of invalid) {
    it(`${code} is an error`, () => {
      const issues = runProgram(declarations + code);
      expect(issues.map(issue => issue.getMessage())).to.deep.equal(
        ["line_index( ) requires a table expression with a key, not an index"]);
    });
  }

  const valid = [
    `i = line_index( itab[ table_line = 1 ] ).`,
    `i = line_index( rows[ a = 1 ] ).`,
    `i = line_index( rows[ a = 1 b = 2 ] ).`,
    `i = line_index( rows[ index = 1 ] ).`,
    `i = line_index( rows[ a = itab[ 1 ] ] ).`,
    `i = line_index( rows[ ('A') = 1 ] ).`,
    `i = line_index( rows[ KEY k b = 1 ] ).`,
    `i = line_index( rows[ KEY k COMPONENTS b = 1 ] ).`,
    `i = line_index( deep[ 1 ]-rows[ a = 1 ] ).`,
    `IF line_exists( itab[ 1 ] ). ENDIF.`,
    `IF line_exists( rows[ KEY k INDEX 1 ] ). ENDIF.`,
  ];

  for (const code of valid) {
    it(`${code} is valid`, () => {
      const issues = runProgram(declarations + code);
      expect(issues.map(issue => issue.getMessage())).to.deep.equal([]);
    });
  }
});
