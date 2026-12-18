import {expect} from "chai";
import {Message} from "../../../src/abap/types/message";

describe("Types, Message", () => {

  it("Count placeholders, 4 expected", () => {
    const msg = new Message("000", "& & & &", "ZFOOBAR");
    expect(msg.getPlaceholderCount()).to.equal(4);
  });

  it("Count placeholders, 2 expected", () => {
    const msg = new Message("000", "moo &1 &2 foo", "ZFOOBAR");
    expect(msg.getPlaceholderCount()).to.equal(2);
  });

  it("Count placeholders, 0 expected", () => {
    const msg = new Message("000", "hello world", "ZFOOBAR");
    expect(msg.getPlaceholderCount()).to.equal(0);
  });

  it("Count placeholders, 0 expected, escaped", () => {
    const msg = new Message("000", "hello && world", "ZFOOBAR");
    expect(msg.getPlaceholderCount()).to.equal(0);
  });

  it("counts repeated, mixed, and escaped placeholders", () => {
    for (const [value, count] of [["&1 &2 &1 &1", 2], ["&4 &4", 4], ["& & &1 && &9", 3], ["&&&1", 1]] as const) {
      expect(new Message("001", value, "ZFOOBAR").getPlaceholderCount()).to.equal(count);
    }
  });

});