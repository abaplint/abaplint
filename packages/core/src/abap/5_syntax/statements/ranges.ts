import * as Expressions from "../../2_statements/expressions";
import {definitionToken} from "../_dashed_variable";
import {StatementNode} from "../../nodes";
import {TypedIdentifier} from "../../types/_typed_identifier";
import {StructureType, TableType, CharacterType, TableKeyType} from "../../types/basic";
import {BasicTypes} from "../basic_types";
import {StatementSyntax} from "../_statement_syntax";
import {SyntaxInput, syntaxIssue} from "../_syntax_input";
import {AssertError} from "../assert_error";

export class Ranges implements StatementSyntax {
  public runSyntax(node: StatementNode, input: SyntaxInput) {
    if (input.scope.isAnyOO()) {
      const message = "RANGES is not allowed within classes";
      input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
    }

    const nameExpr = node.findFirstExpression(Expressions.DefinitionName);
    const nameToken = nameExpr ? definitionToken(nameExpr) : undefined;

    const typeExpression = node.findFirstExpression(Expressions.SimpleFieldChain2);
    if (typeExpression === undefined) {
      throw new AssertError("Ranges, unexpected node");
    }

    const found = new BasicTypes(input).resolveLikeName(typeExpression);
    if (found && nameToken) {
      const structure = new StructureType([
        {name: "sign", type: new CharacterType(1)},
        {name: "option", type: new CharacterType(2)},
        {name: "low", type: found},
        {name: "high", type: found},
      ]);
      const type = new TableType(structure, {withHeader: true, keyType: TableKeyType.default});
      const id = new TypedIdentifier(nameToken, input.filename, type);
      input.scope.addIdentifier(id);
    }
  }
}
