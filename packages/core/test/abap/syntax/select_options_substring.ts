import {expect} from "chai";
import * as Basic from "../../../src/abap/types/basic";
import {Registry} from "../../../src/registry";
import {SyntaxLogic} from "../../../src/abap/5_syntax/syntax";
import {ABAPObject} from "../../../src/objects/_abap_object";
import {Position} from "../../../src/position";
import {MemoryFile} from "../../../src/files/memory_file";
import {AbstractType} from "../../../src/abap/types/basic/_abstract_type";

// the issues, and the type of the column LOW of the selection table s_group
function run(abap: string): {messages: string[], low: AbstractType | undefined} {
  const filename = "zfoobar.prog.abap";
  const reg = new Registry().addFile(new MemoryFile(filename, abap)).parse();
  const result = new SyntaxLogic(reg, reg.getFirstObject() as ABAPObject).run();
  const found = result.spaghetti.lookupPosition(new Position(1, 1), filename)?.findVariable("s_group");
  const type = found?.getType();
  const row = type instanceof Basic.TableType ? type.getRowType() : undefined;
  const low = row instanceof Basic.StructureType ? row.getComponentByName("LOW") : undefined;
  return {messages: result.issues.map(i => i.getMessage()), low};
}

const item = `
TYPES: BEGIN OF ty_item,
         group_code TYPE c LENGTH 18,
         posted_on  TYPE d,
         quantity   TYPE i,
       END OF ty_item.
DATA wa_item TYPE ty_item.`;

describe("syntax.ts, SELECT-OPTIONS FOR with offset and length", () => {

  it("ok, offset and length", () => {
    const {messages, low} = run(item + `
SELECT-OPTIONS s_group FOR wa_item-group_code+3(5).`);
    expect(messages).to.deep.equal([]);
    expect(low).to.be.instanceof(Basic.CharacterType);
    expect((low as Basic.CharacterType).getLength()).to.equal(5);
  });

  it("ok, offset only, the rest of the field", () => {
    const {messages, low} = run(item + `
SELECT-OPTIONS s_group FOR wa_item-group_code+3.`);
    expect(messages).to.deep.equal([]);
    expect(low).to.be.instanceof(Basic.CharacterType);
    expect((low as Basic.CharacterType).getLength()).to.equal(15);
  });

  it("ok, length only", () => {
    const {messages, low} = run(item + `
SELECT-OPTIONS s_group FOR wa_item-group_code(4).`);
    expect(messages).to.deep.equal([]);
    expect(low).to.be.instanceof(Basic.CharacterType);
    expect((low as Basic.CharacterType).getLength()).to.equal(4);
  });

  it("ok, offset and length up to the end of the field", () => {
    const {messages, low} = run(item + `
SELECT-OPTIONS s_group FOR wa_item-group_code+10(8).`);
    expect(messages).to.deep.equal([]);
    expect((low as Basic.CharacterType).getLength()).to.equal(8);
  });

  it("ok, substring of a date has type n", () => {
    const {messages, low} = run(item + `
SELECT-OPTIONS s_group FOR wa_item-posted_on+4(2).`);
    expect(messages).to.deep.equal([]);
    expect(low).to.be.instanceof(Basic.NumericType);
    expect((low as Basic.NumericType).getLength()).to.equal(2);
  });

  it("ok, offset and length on an elementary field", () => {
    const {messages, low} = run(`
DATA code TYPE c LENGTH 10.
SELECT-OPTIONS s_group FOR code+2(3).`);
    expect(messages).to.deep.equal([]);
    expect((low as Basic.CharacterType).getLength()).to.equal(3);
  });

  it("error, the component does not exist", () => {
    const {messages, low} = run(item + `
SELECT-OPTIONS s_group FOR wa_item-group_name+3(5).`);
    // reported by the rule unknown_types
    expect(messages).to.deep.equal([]);
    expect(low).to.be.instanceof(Basic.UnknownType);
    expect((low as Basic.UnknownType).getError()).to.include("field not part of structure");
  });

  it("error, offset outside of the field", () => {
    const {messages} = run(item + `
SELECT-OPTIONS s_group FOR wa_item-group_code+18(1).`);
    expect(messages).to.deep.equal(["Offset 18 is outside the field of length 18"]);
  });

  it("error, offset and length beyond the end of the field", () => {
    const {messages} = run(item + `
SELECT-OPTIONS s_group FOR wa_item-group_code+3(16).`);
    expect(messages).to.deep.equal(["Length 16 exceeds the remaining length 15 of the field"]);
  });

  it("error, length beyond the end of the field", () => {
    const {messages} = run(item + `
SELECT-OPTIONS s_group FOR wa_item-group_code(19).`);
    expect(messages).to.deep.equal(["Length 19 exceeds the remaining length 18 of the field"]);
  });

  it("error, substring of an integer", () => {
    const {messages} = run(item + `
SELECT-OPTIONS s_group FOR wa_item-quantity+1(2).`);
    expect(messages).to.deep.equal([`Field type "I" does not permit substrings to be accessed`]);
  });
});
