import {expect} from "chai";
import {runProgram} from "./_syntax_utils";

const types = `
TYPES: BEGIN OF ty_s,
         kind TYPE i,
         name TYPE string,
         text TYPE string,
       END OF ty_s.`;

function messages(abap: string): string[] {
  return runProgram(abap).map(i => i.getMessage());
}

describe("Syntax - READ TABLE WITH TABLE KEY names every key component", () => {

  it("hashed table, a part of the key", () => {
    expect(messages(types + `
DATA lt TYPE HASHED TABLE OF ty_s WITH UNIQUE KEY kind name.
DATA ls TYPE ty_s.
READ TABLE lt INTO ls WITH TABLE KEY name = 'A'.`)).to.deep.equal([
      `Component "KIND" of key "PRIMARY_KEY" of table "LT" is not specified or is incomplete`]);
  });

  it("sorted table, a part of the key", () => {
    expect(messages(types + `
DATA lt TYPE SORTED TABLE OF ty_s WITH UNIQUE KEY kind name.
READ TABLE lt WITH TABLE KEY kind = 1 TRANSPORTING NO FIELDS.`)).to.deep.equal([
      `Component "NAME" of key "PRIMARY_KEY" of table "LT" is not specified or is incomplete`]);
  });

  it("secondary key by name, a part of it", () => {
    expect(messages(types + `
DATA lt TYPE STANDARD TABLE OF ty_s WITH EMPTY KEY
  WITH UNIQUE HASHED KEY by_name COMPONENTS kind name.
READ TABLE lt WITH TABLE KEY by_name COMPONENTS name = 'A' TRANSPORTING NO FIELDS.`)).to.deep.equal([
      `Component "KIND" of key "BY_NAME" of table "LT" is not specified or is incomplete`]);
  });

  it("the whole key, in another order, no issue", () => {
    expect(messages(types + `
DATA lt TYPE HASHED TABLE OF ty_s WITH UNIQUE KEY kind name.
DATA ls TYPE ty_s.
READ TABLE lt INTO ls WITH TABLE KEY name = 'A' kind = 1.
READ TABLE lt INTO ls WITH TABLE KEY primary_key COMPONENTS kind = 1 name = 'A'.`)).to.deep.equal([]);
  });

  it("full substrings on two structured key fields, no issue", () => {
    const abap = `
TYPES: BEGIN OF ty_key,
         text TYPE c LENGTH 26,
         category TYPE c LENGTH 8,
       END OF ty_key.
TYPES: BEGIN OF ty_source,
         text_value TYPE c LENGTH 40,
         category_value TYPE c LENGTH 12,
       END OF ty_source.
DATA lt_keys TYPE SORTED TABLE OF ty_key WITH UNIQUE KEY text category.
DATA ls_source TYPE ty_source.
READ TABLE lt_keys TRANSPORTING NO FIELDS
                   WITH TABLE KEY
                   text(26) = ls_source-text_value(26)
                   category(8) = ls_source-category_value(8).`;
    expect(messages(abap)).to.deep.equal([]);
  });

  it("full table_line substring on a structured row, no issue", () => {
    const abap = `
TYPES: BEGIN OF ty_key,
         text TYPE c LENGTH 26,
         category TYPE c LENGTH 8,
       END OF ty_key.
TYPES: BEGIN OF ty_source,
         text_value TYPE c LENGTH 40,
         category_value TYPE c LENGTH 12,
       END OF ty_source.
DATA lt_keys TYPE SORTED TABLE OF ty_key WITH UNIQUE KEY text category.
DATA ls_source TYPE ty_source.
READ TABLE lt_keys TRANSPORTING NO FIELDS
                   WITH TABLE KEY
                   table_line(34) = ls_source(26).`;
    expect(messages(abap)).to.deep.equal([]);
  });

  it("full table_line substring on keyed fields with an extra row field, no issue", () => {
    const abap = `
TYPES: BEGIN OF ty_key,
         text     TYPE c LENGTH 26,
         category TYPE c LENGTH 8,
         foobar   TYPE i,
       END OF ty_key.
TYPES: BEGIN OF ty_source,
         text_value     TYPE c LENGTH 40,
         category_value TYPE c LENGTH 12,
       END OF ty_source.
DATA lt_keys TYPE SORTED TABLE OF ty_key WITH UNIQUE KEY text category.
DATA ls_source TYPE ty_source.
READ TABLE lt_keys TRANSPORTING NO FIELDS
                   WITH TABLE KEY
                   table_line(34) = ls_source(26).`;
    expect(messages(abap)).to.deep.equal([]);
  });

  it("WITH KEY, a free key, no issue", () => {
    expect(messages(types + `
DATA lt TYPE HASHED TABLE OF ty_s WITH UNIQUE KEY kind name.
DATA ls TYPE ty_s.
READ TABLE lt INTO ls WITH KEY name = 'A'.`)).to.deep.equal([]);
  });

  it("default key and table_line, no issue", () => {
    expect(messages(types + `
DATA lt TYPE STANDARD TABLE OF ty_s WITH DEFAULT KEY.
DATA lt_i TYPE SORTED TABLE OF i WITH UNIQUE KEY table_line.
DATA ls TYPE ty_s.
READ TABLE lt INTO ls WITH TABLE KEY name = 'A'.
READ TABLE lt_i WITH TABLE KEY table_line = 1 TRANSPORTING NO FIELDS.`)).to.deep.equal([]);
  });

});
