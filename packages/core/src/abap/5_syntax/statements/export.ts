import * as Expressions from "../../2_statements/expressions";
import {ExpressionNode, StatementNode} from "../../nodes";
import {Dynamic} from "../expressions/dynamic";
import {Source} from "../expressions/source";
import {Target} from "../expressions/target";
import {StatementSyntax} from "../_statement_syntax";
import {SyntaxInput} from "../_syntax_input";
import {ReferenceType} from "../_reference";

export class Export implements StatementSyntax {
  public runSyntax(node: StatementNode, input: SyntaxInput): void {

    for (const s of node.findAllExpressions(Expressions.Source)) {
      Source.runSyntax(s, input);
    }

    for (const t of node.findDirectExpressions(Expressions.Target)) {
      Target.runSyntax(t, input);
    }

    for (const d of node.findDirectExpressions(Expressions.Dynamic)) {
      Dynamic.runSyntax(d, input);
    }

    this.shortForm(node, input);

    const databaseName = node.findExpressionAfterToken("DATABASE");
    if (databaseName) {
      const found = input.scope.getDDIC()?.lookupTableOrView(databaseName.concatTokens());
      if (found) {
        input.scope.getDDICReferences().addUsing(input.scope.getParentObj(), {object: found.object});
      }
    }

  }

  /** "EXPORT dobj TO ...", without FROM or "=" the name is also the data object */
  private shortForm(node: StatementNode, input: SyntaxInput): void {
    const children = node.getChildren();
    for (let i = 1; i < children.length; i++) {
      const child = children[i];
      const next = children[i + 1]?.concatTokens().toUpperCase();
      if (!(child instanceof ExpressionNode)
          || !(child.get() instanceof Expressions.FieldSub || child.get() instanceof Expressions.FieldSymbol)
          || next === "FROM" || next === "=") {
        continue;
      }
      const token = child.getFirstToken();
      const found = input.scope.findVariable(token.getStr());
      if (found) {
        input.scope.addReference(token, found, ReferenceType.DataReadReference, input.filename);
      }
    }
  }
}