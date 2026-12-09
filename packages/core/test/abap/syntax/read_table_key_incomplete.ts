import {expect} from "chai";
import {runProgram} from "./syntax";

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
