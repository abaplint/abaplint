import * as Expressions from "../../2_statements/expressions";
import {StatementNode} from "../../nodes";
import {Source} from "../expressions/source";
import {Target} from "../expressions/target";
import {StatementSyntax} from "../_statement_syntax";
import {LanguageVersion, Release, releaseAtLeast} from "../../../version";
import {TableType} from "../../types/basic";
import {SyntaxInput, syntaxIssue} from "../_syntax_input";
import {checkCorrespondingOperands} from "../_corresponding_operands";

export class MoveCorresponding implements StatementSyntax {
  public runSyntax(node: StatementNode, input: SyntaxInput): void {

    const s = node.findDirectExpression(Expressions.Source);
    const t = node.findDirectExpression(Expressions.SimpleTarget);
    if (s === undefined || t === undefined) {
      const message = "MoveCorresponding, source or target not found";
      input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
      return;
    }

    const sourceType = Source.runSyntax(s, input);
    const targetType = Target.runSyntax(t, input);

    if (!releaseAtLeast(input.scope.getRelease(), Release.v740sp05)
        && input.scope.getLanguageVersion() !== LanguageVersion.Cloud
        && !input.scope.getOpenABAP()) {
      if (sourceType instanceof TableType && sourceType.isWithHeader() === false) {
        const message = "MOVE-CORRESPONDING with tables possible from v740sp05";
        input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
        return;
      } else if (targetType instanceof TableType && targetType.isWithHeader() === false) {
        const message = "MOVE-CORRESPONDING with tables possible from v740sp05";
        input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
        return;
      }
    }

    checkCorrespondingOperands(
      {name: `"${s.concatTokens()}"`, token: s.getFirstToken(), type: sourceType},
      {name: `"${t.concatTokens()}"`, token: t.getFirstToken(), type: targetType},
      input);
  }
}
