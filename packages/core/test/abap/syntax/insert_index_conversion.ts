import {expect} from "chai";
import {runProgram} from "./_syntax_utils";

describe("syntax.ts, INSERT INTO itab INDEX converts the work area to the row type", () => {
  const program = (statement: string): string => `
TYPES ty_c2 TYPE c LENGTH 2.
TYPES ty_c4 TYPE c LENGTH 4.
TYPES: BEGIN OF ty_row,
         k TYPE string,
         n TYPE i,
       END OF ty_row.
CONSTANTS co TYPE c LENGTH 4 VALUE 'abcd'.
DATA strings TYPE STANDARD TABLE OF string WITH EMPTY KEY.
DATA sorted TYPE SORTED TABLE OF string WITH NON-UNIQUE KEY table_line.
DATA header TYPE STANDARD TABLE OF string WITH HEADER LINE.
DATA c2s TYPE STANDARD TABLE OF ty_c2 WITH EMPTY KEY.
DATA c4s TYPE STANDARD TABLE OF ty_c4 WITH EMPTY KEY.
DATA ints TYPE STANDARD TABLE OF i WITH EMPTY KEY.
DATA int8s TYPE STANDARD TABLE OF int8 WITH EMPTY KEY.
DATA txt TYPE c LENGTH 4 VALUE 'abcd'.
DATA str TYPE string.
DATA int TYPE i.
DATA row TYPE ty_row.
DATA ref TYPE REF TO i.
FIELD-SYMBOLS <c> TYPE c.
${statement}`;

  const ok = [
    // c into string
    "INSERT txt INTO strings INDEX 1.",
    "INSERT txt+1(2) INTO strings INDEX 1.",
    "INSERT txt+1(int) INTO strings INDEX 1.",
    "INSERT <c> INTO strings INDEX 1.",
    "INSERT co INTO strings INDEX 1.",
    "INSERT 'abcd' INTO strings INDEX 1.",
    "INSERT space INTO strings INDEX 1.",
    "INSERT sy-uname INTO strings INDEX 1.",
    "INSERT CONV ty_c4( str ) INTO strings INDEX 1.",
    "INSERT txt INTO sorted INDEX 1.",
    "INSERT txt INTO header INDEX 1.",
    "INSERT txt INTO header[] INDEX 1.",
    "INSERT txt INTO strings INDEX 1 REFERENCE INTO DATA(row_ref).",
    "INSERT txt INTO strings INDEX 1 ASSIGNING FIELD-SYMBOL(<row>).\nDATA(row_ref) = REF string( <row> ).",
    // the short form in a loop
    "LOOP AT strings INTO str.\nINSERT txt INTO strings.\nENDLOOP.",
    // a literal of another length
    "INSERT 'ab' INTO c4s INDEX 1.",
    "INSERT 'abcd' INTO c2s INDEX 1.",
    "INSERT '' INTO c2s INDEX 1.",
    // numbers
    "INSERT int INTO int8s INDEX 1.",
    "INSERT 12 INTO int8s INDEX 1.",
    "INSERT int + 1 INTO int8s INDEX 1.",
    "INSERT strlen( txt ) INTO int8s INDEX 1.",
    "INSERT 3000000000 INTO int8s INDEX 1.",
    "INSERT 3000000000 INTO ints INDEX 1.",
    // LINES OF converts the rows, with and without TABLE
    "INSERT LINES OF c4s INTO strings INDEX 1.",
    "INSERT LINES OF c4s INTO TABLE strings.",
    "INSERT LINES OF c4s INTO header INDEX 1.",
    "INSERT LINES OF c4s INTO TABLE header.",
    // no conversion needed
    "INSERT str INTO TABLE strings.",
    "INSERT txt INTO TABLE c4s.",
  ];

  const notCompatible = [
    // not convertible
    "INSERT row INTO strings INDEX 1.",
    "INSERT ref INTO strings INDEX 1.",
    "INSERT strings INTO strings INDEX 1.",
    "LOOP AT strings INTO str.\nINSERT ref INTO strings.\nENDLOOP.",
    // convertible, but INTO TABLE needs a compatible work area
    "INSERT txt INTO TABLE strings.",
    "INSERT txt+1(2) INTO TABLE strings.",
    "INSERT <c> INTO TABLE strings.",
    "INSERT 'abcd' INTO TABLE strings.",
    "INSERT txt INTO TABLE sorted.",
    "INSERT txt INTO TABLE header.",
    "INSERT 'ab' INTO TABLE c4s.",
    "INSERT 'abcd' INTO TABLE c2s.",
    "INSERT txt INTO TABLE ints.",
    "INSERT int INTO TABLE int8s.",
    "INSERT 3000000000 INTO TABLE int8s.",
  ];

  for (const statement of ok) {
    it("ok, " + statement, () => {
      const issues = runProgram(program(statement));
      expect(issues.length).to.equal(0, issues[0]?.getMessage());
    });
  }

  for (const statement of notCompatible) {
    it("error, " + statement, () => {
      const issues = runProgram(program(statement));
      expect(issues.length).to.equal(1, issues.map(i => i.getMessage()).join(", "));
      expect(issues[0].getMessage()).to.equal("Types not compatible");
    });
  }
});
