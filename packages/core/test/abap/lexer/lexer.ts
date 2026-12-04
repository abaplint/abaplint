import {expect} from "chai";
import {Identifier, AssociationName, StringTemplate, StringTemplateBegin, StringTemplateEnd, StringTemplateMiddle, StringToken, WInstanceArrow, WBracketRight, WBracketRightW, BracketRight, ParenRight, ParenRightW} from "../../../src/abap/1_lexer/tokens";
import {getTokens} from "../_utils";

describe("lexer", () => {

  it("arrow whitespace", () => {
    const tokens = getTokens(") ->text");
    expect(tokens.length).to.equal(3);
    expect(tokens[1]).to.be.instanceof(WInstanceArrow);
  });

  it("only one token, test it doesnt crash", () => {
    const tokens = getTokens(".");
    expect(tokens.length).to.equal(1);
  });

  it("two tokens", () => {
    const tokens = getTokens('`foo` "#EC NOTEXT');
    expect(tokens.length).to.equal(2);
  });

  it("two tokens, no space", () => {
    const tokens = getTokens('`foo`"#EC NOTEXT');
    expect(tokens.length).to.equal(2);
  });

  it("string template", () => {
    const tokens = getTokens("|{ sdf }|");
    expect(tokens.length).to.equal(3);
    expect(tokens[0]).to.be.instanceof(StringTemplateBegin);
    expect(tokens[2]).to.be.instanceof(StringTemplateEnd);
  });

  it("string template", () => {
    const tokens = getTokens("|{ sdf }sdf|");
    expect(tokens.length).to.equal(3);
    expect(tokens[0]).to.be.instanceof(StringTemplateBegin);
    expect(tokens[2]).to.be.instanceof(StringTemplateEnd);
  });

  it("string template, error", () => {
    const tokens = getTokens("|{sdf }|");
    expect(tokens.length).to.equal(3);
    expect(tokens[0]).to.not.be.instanceof(StringTemplateBegin);
  });

  it("string template, error 2", () => {
    const tokens = getTokens("|{ sdf}|");
    expect(tokens.length).to.equal(3);
    expect(tokens[2]).to.not.be.instanceof(StringTemplateEnd);
  });

  it("two comments, same column", () => {
    const tokens = getTokens(`
 " hello
 " world`);
    expect(tokens.length).to.equal(2);
    expect(tokens[0].getCol()).to.equal(tokens[1].getCol(), "comments should be in same column");
  });

  it("AssociationName: no space before backslash", () => {
    const tokens = getTokens("tab\\_assoc");
    expect(tokens.length).to.equal(2);
    expect(tokens[0]).to.be.instanceof(Identifier);
    expect(tokens[1]).to.be.instanceof(AssociationName);
    expect(tokens[1].getStr()).to.equal("\\_assoc");
  });

  it("AssociationName: multi-hop no space", () => {
    const tokens = getTokens("tab\\_assoc1\\_assoc2");
    expect(tokens.length).to.equal(3);
    expect(tokens[1]).to.be.instanceof(AssociationName);
    expect(tokens[2]).to.be.instanceof(AssociationName);
  });

  it("AssociationName: space before backslash emits Identifier, not AssociationName", () => {
    const tokens = getTokens("tab \\_assoc");
    expect(tokens.length).to.equal(2);
    expect(tokens[0]).to.be.instanceof(Identifier);
    expect(tokens[1]).to.be.instanceof(Identifier);
    expect(tokens[1]).to.not.be.instanceof(AssociationName);
  });

  it("AssociationName: after tilde no space", () => {
    const tokens = getTokens("t1~\\_assoc");
    expect(tokens.length).to.equal(2);
    expect(tokens[0]).to.be.instanceof(Identifier);
    expect(tokens[0].getStr()).to.equal("t1~");
    expect(tokens[1]).to.be.instanceof(AssociationName);
  });

  it("ping literal, no separator after", () => {
    const tokens = getTokens("`x`b");
    expect(tokens.length).to.equal(1);
    expect(tokens[0]).to.not.be.instanceof(StringToken);
    expect(tokens[0].getStr()).to.equal("`x`b");
  });

  it("quoted literal, no separator after", () => {
    const tokens = getTokens("'x'b");
    expect(tokens.length).to.equal(2);
    expect(tokens[0]).to.be.instanceof(StringToken);
    expect(tokens[0].getStr()).to.equal("'x'");
    expect(tokens[1].getStr()).to.equal("b");
  });

  it("quoted literal, text element", () => {
    const tokens = getTokens("'x'(001)");
    expect(tokens[0]).to.be.instanceof(StringToken);
    expect(tokens[0].getStr()).to.equal("'x'");
  });

  it("string template, no separator after", () => {
    const tokens = getTokens("|x|b");
    expect(tokens.length).to.equal(1);
    expect(tokens[0]).to.not.be.instanceof(StringTemplate);
    expect(tokens[0].getStr()).to.equal("|x|b");
  });

  it("string template end, no separator after", () => {
    const tokens = getTokens("|{ a }b|c");
    expect(tokens[tokens.length - 1]).to.not.be.instanceof(StringTemplateEnd);
    expect(tokens[tokens.length - 1].getStr()).to.equal("}b|c");
  });

  it("ping literal, separator after", () => {
    for (const after of [" ", ".", ",", ":", `"`, "(", ")", "[", "]", ""]) {
      const tokens = getTokens("`x`" + after);
      expect(tokens[0], after).to.be.instanceof(StringToken);
      expect(tokens[0].getStr(), after).to.equal("`x`");
    }
  });

  it("string template, separator after", () => {
    for (const after of [" ", ".", ",", ":", `"`, "(", ")", "[", "]", ""]) {
      const tokens = getTokens("|x|" + after);
      expect(tokens[0], after).to.be.instanceof(StringTemplate);
      expect(tokens[0].getStr(), after).to.equal("|x|");
    }
  });

  it("AssociationName: backslash inside string template is Identifier", () => {
    const tokens = getTokens("|{ \\_var }|");
    expect(tokens.length).to.equal(3);
    expect(tokens[0]).to.be.instanceof(StringTemplateBegin);
    expect(tokens[1]).to.not.be.instanceof(AssociationName);
  });

  it("string template, escaped backslash before an escaped pipe", () => {
    const tokens = getTokens("|\\\\\\||.");
    expect(tokens.length).to.equal(2);
    expect(tokens[0]).to.be.instanceof(StringTemplate);
    expect(tokens[0].getStr()).to.equal("|\\\\\\||");
  });

  it("string template, escaped backslash before an escaped brace", () => {
    const tokens = getTokens("|\\\\\\{|.");
    expect(tokens.length).to.equal(2);
    expect(tokens[0]).to.be.instanceof(StringTemplate);
  });

  it("string template, two escaped backslashes before the closing pipe", () => {
    const tokens = getTokens("|\\\\\\\\|.");
    expect(tokens.length).to.equal(2);
    expect(tokens[0].getStr()).to.equal("|\\\\\\\\|");
  });

  it("literal directly before ], counts as whitespace", () => {
    const tokens = getTokens("itab[ key = 'A']-field");
    expect(tokens[5]).to.be.instanceof(WBracketRight);
  });

  it("literal directly before ], end of file", () => {
    const tokens = getTokens("itab[ key = 'A']");
    expect(tokens[5]).to.be.instanceof(WBracketRightW);
  });

  it("identifier directly before ], no whitespace", () => {
    const tokens = getTokens("itab[ key = foo]-field");
    expect(tokens[5]).to.be.instanceof(BracketRight);
  });

  it("literal directly before ), not whitespace, parser_missing_space reports it", () => {
    expect(getTokens("foo( 'A')-bar")[3]).to.be.instanceof(ParenRight);
    expect(getTokens("foo( 'A')")[3]).to.be.instanceof(ParenRightW);
  });

  it("literal directly before } in string template", () => {
    const tokens = getTokens("|{ num PAD = '0'}|");
    expect(tokens.length).to.equal(6);
    expect(tokens[0]).to.be.instanceof(StringTemplateBegin);
    expect(tokens[4]).to.be.instanceof(StringToken);
    expect(tokens[5]).to.be.instanceof(StringTemplateEnd);
  });

  it("literal directly before } in string template, middle", () => {
    const tokens = getTokens("|{ num PAD = '0'} and { num }|");
    expect(tokens[5]).to.be.instanceof(StringTemplateMiddle);
    expect(tokens[5].getStr()).to.equal("} and {");
  });

  it("identifier directly before } in string template", () => {
    const tokens = getTokens("|{ num}|");
    expect(tokens[tokens.length - 1]).to.not.be.instanceof(StringTemplateEnd);
  });

});
