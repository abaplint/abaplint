import * as Expressions from "../../2_statements/expressions";
import {StatementNode} from "../../nodes";
import {Source} from "../expressions/source";
import {TableExpression} from "../expressions/table_expression";
import {Target} from "../expressions/target";
import {StatementSyntax} from "../_statement_syntax";
import {InlineData} from "../expressions/inline_data";
import {AnyType, DataReference} from "../../types/basic";
import {SyntaxInput, syntaxIssue} from "../_syntax_input";
import {checkDataReferenceTyping, hasGenericLengthFieldSymbol} from "../_typing_check";

export class GetReference implements StatementSyntax {
  public runSyntax(node: StatementNode, input: SyntaxInput): void {
    const s = node.findDirectExpression(Expressions.Source);
    if (TableExpression.checkNotDataObject(input, s, "GET REFERENCE OF")) {
      return;
    }
    const type = Source.runSyntax(s, input);

    const target = node.findDirectExpression(Expressions.Target);
    const inline = target?.findDirectExpression(Expressions.InlineData);
// todo: error if inline field symbol
    if (inline) {
      if (type instanceof AnyType) {
        const message = "GET REFERENCE generic and inline declaration not possible";
        input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
        return;
      }
      InlineData.runSyntax(inline, input, type ? new DataReference(type) : undefined);
    } else if (target) {
      const targetType = Target.runSyntax(target, input);
      // the type of an offset and length access, or of a field symbol TYPE c, is not checked, its length is not known statically
      if (s !== undefined && type !== undefined
          && s.findFirstExpression(Expressions.FieldOffset) === undefined
          && s.findFirstExpression(Expressions.FieldLength) === undefined
          && hasGenericLengthFieldSymbol(s, input) === false) {
        checkDataReferenceTyping(target, new DataReference(type), targetType, input);
      }
    }
  }
}