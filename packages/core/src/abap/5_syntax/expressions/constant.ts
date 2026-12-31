import {ExpressionNode} from "../../nodes";
import {CharacterType, IntegerType, PackedType, StringType} from "../../types/basic";
import {AbstractType} from "../../types/basic/_abstract_type";
import {Integer} from "../../2_statements/expressions";
import {SyntaxInput, syntaxIssue} from "../_syntax_input";
import {StringToken} from "../../1_lexer/tokens";

export class Constant {
  public static runSyntax(node: ExpressionNode, input?: SyntaxInput): AbstractType {
    const integer = node.findDirectExpression(Integer);
    if (integer) {
      if (input) {
        this.checkNumberLength(node, input);
      }
      return this.numberType(integer.concatTokens());
    }

    const first = node.getFirstToken().getStr();
    if (first.startsWith("'")) {
      // the literal '' holds one blank
      const len = Math.max(this.literalLength(node), 1);
      return new CharacterType(len, {derivedFromConstant: true});
    } else if (first.startsWith("`")) {
      return StringType.get({derivedFromConstant: true});
    } else {
      return StringType.get();
    }
  }

  // literals joined with the literal operator "&" form one literal at compile time,
  // and a literal holds at most 255 characters, counted without the delimiters
  public static checkConcatenatedLength(node: ExpressionNode, input: SyntaxInput): void {
    const length = this.literalLength(node);
    if (length > 255) {
      const message = "The text literal \"" + node.getFirstToken().getStr().substring(0, 25) + "...\" is longer than 255 characters";
      input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
    }
  }

  // a number literal holds at most 31 digits, leading zeros counted and the sign not
  public static checkNumberLength(node: ExpressionNode, input: SyntaxInput): void {
    const integer = node.get() instanceof Integer ? node : node.findDirectExpression(Integer);
    if (integer === undefined) {
      return;
    }
    const digits = integer.concatTokens().replace(/\D/g, "");
    if (digits.length > 31) {
      const message = "The number literal \"" + digits.substring(0, 25) + "...\" has more than 31 digits";
      input.issues.push(syntaxIssue(input, integer.getFirstToken(), message));
    }
  }

  // the characters of a character literal, its parts joined with "&" keeping their trailing blanks
  private static literalLength(node: ExpressionNode): number {
    let length = 0;
    for (const token of node.getAllTokens()) {
      const str = token.getStr();
      if (!(token instanceof StringToken)) {
        // "&" and text symbols, "'abc'(001)"
        continue;
      }
      const delimiter = str.substring(0, 1);
      // a doubled delimiter inside the literal is one character
      length += str.substring(1, str.length - 1).split(delimiter + delimiter).join(delimiter).length;
    }
    return length;
  }

  // a number literal is of type i if its value is in the range of i, else of type p without decimals,
  // with length 8 for up to 15 digits and length 16 above, leading zeros not counted
  private static numberType(literal: string): AbstractType {
    const value = Number(literal.replace(/\s/g, ""));
    if (value >= -2147483648 && value <= 2147483647) {
      return IntegerType.get({derivedFromConstant: true});
    }
    const digits = literal.replace(/\D/g, "").replace(/^0+/, "");
    return new PackedType(digits.length <= 15 ? 8 : 16, 0, {derivedFromConstant: true});
  }
}