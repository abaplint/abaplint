import * as Expressions from "../../2_statements/expressions";
import {StatementNode} from "../../nodes";
import {IdentifierMeta, TypedIdentifier} from "../../types/_typed_identifier";
import {DataDefinition} from "../expressions/data_definition";
import {UnknownType} from "../../types/basic/unknown_type";
import {SyntaxInput} from "../_syntax_input";
import {voidIfGeneric, withStandardKey} from "../_generic_definition";
import {checkReservedName} from "../_reserved_names";

export class ClassData {
  public runSyntax(node: StatementNode, input: SyntaxInput): TypedIdentifier | undefined {
    const dd = node.findFirstExpression(Expressions.DataDefinition);
    if (dd) {
      const found = DataDefinition.runSyntax(dd, input);
      if (found === undefined) {
        return undefined;
      }
      checkReservedName(found.getToken(), input);
      const generic = voidIfGeneric(found.getToken(), found.getType(), "DATA definition cannot be generic, " + found.getName(), node, input);
      if (generic) {
        return generic;
      }
      const meta = [...found.getMeta(), IdentifierMeta.Static];
      return new TypedIdentifier(found.getToken(), input.filename, withStandardKey(found).getType(), meta, found.getValue());
    }

    const fallback = node.findFirstExpression(Expressions.NamespaceSimpleName);
    if (fallback) {
      return new TypedIdentifier(fallback.getFirstToken(), input.filename, new UnknownType("class data, fallback"));
    }

    return undefined;
  }
}