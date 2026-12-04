import * as Expressions from "../../2_statements/expressions";
import {StatementNode} from "../../nodes";
import {IdentifierMeta, TypedIdentifier} from "../../types/_typed_identifier";
import {StatementSyntax} from "../_statement_syntax";
import {UnknownType} from "../../types/basic/unknown_type";
import {SyntaxInput} from "../_syntax_input";
import {BasicTypes} from "../basic_types";

// "NODES node" declares a work area for a node of the logical database, like "TABLES node" it is typed
// by the dictionary table or structure of the same name, or by the type given in "NODES node TYPE type"
export class Nodes implements StatementSyntax {
  public runSyntax(node: StatementNode, input: SyntaxInput): void {
    const nameToken = node.findDirectExpression(Expressions.Field)?.getFirstToken();
    if (nameToken === undefined) {
      return;
    }

    const typeName = node.findDirectExpression(Expressions.TypeName);
    if (typeName) {
      const type = new BasicTypes(input).resolveTypeName(typeName) ?? new UnknownType("Nodes, type not found");
      input.scope.addIdentifier(new TypedIdentifier(nameToken, input.filename, type, [IdentifierMeta.Tables]));
      return;
    }

    const found = input.scope.getDDIC().lookupTableOrView(nameToken.getStr());
    if (found.object) {
      input.scope.getDDICReferences().addUsing(input.scope.getParentObj(),
                                               {object: found.object, filename: input.filename, token: nameToken});
    }
    input.scope.addIdentifier(new TypedIdentifier(nameToken, input.filename, found.type, [IdentifierMeta.Tables]));
  }
}
