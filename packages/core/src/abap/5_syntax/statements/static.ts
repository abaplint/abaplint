import * as Expressions from "../../2_statements/expressions";
import {StatementNode} from "../../nodes";
import {TypedIdentifier} from "../../types/_typed_identifier";
import {BasicTypes} from "../basic_types";
import {UnknownType} from "../../types/basic";
import {TypeTable} from "../expressions/type_table";
import {SyntaxInput} from "../_syntax_input";
import {voidIfGeneric, withStandardKey} from "../_generic_definition";

export class Static {
  public runSyntax(node: StatementNode, input: SyntaxInput): TypedIdentifier | undefined {
    TypeTable.checkNoReadOnly(node, "STATICS", input);
    const tt = node.findFirstExpression(Expressions.TypeTable);
    if (tt) {
      const ttfound = TypeTable.runSyntax(node, input);
      if (ttfound) {
        return this.notGeneric(ttfound, node, input);
      }
    }

    const basic = new BasicTypes(input);
    const value = node.findFirstExpression(Expressions.Value);
    if (value) {
      basic.findValue(node);
    }

    const found = basic.simpleType(node);
    if (found) {
      if (value) {
        basic.checkEnumValue(node, found.getType());
      }
      return this.notGeneric(found, node, input);
    }

    const fallback = node.findFirstExpression(Expressions.NamespaceSimpleName);
    if (fallback) {
      return new TypedIdentifier(fallback.getFirstToken(), input.filename, new UnknownType("Static, fallback"));
    }

    return undefined;
  }

  /** like DATA, a static variable needs a complete type */
  private notGeneric(found: TypedIdentifier, node: StatementNode, input: SyntaxInput): TypedIdentifier {
    const message = "STATICS definition cannot be generic, " + found.getName();
    return voidIfGeneric(found.getToken(), found.getType(), message, node, input) ?? withStandardKey(found);
  }
}
