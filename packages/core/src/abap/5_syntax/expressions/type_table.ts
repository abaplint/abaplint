import {ExpressionNode, StatementNode} from "../../nodes";
import {TypedIdentifier} from "../../types/_typed_identifier";
import {BasicTypes} from "../basic_types";
import * as Expressions from "../../2_statements/expressions";
import {TableAccessType, TableType, UnknownType} from "../../types/basic";
import {AbstractType} from "../../types/basic/_abstract_type";
import {ScopeType} from "../_scope_type";
import {definitionToken} from "../_dashed_variable";
import {TypeTableKey} from "./type_table_key";
import {SyntaxInput, syntaxIssue} from "../_syntax_input";
import {removeEscape} from "../../4_file_information/_identifier";

export class TypeTable {
  public static runSyntax(node: ExpressionNode | StatementNode, input: SyntaxInput,
                          qualifiedNamePrefix?: string): TypedIdentifier | undefined {
    // todo, input is currently the statement, but should be the expression?
    let nameExpr = node.findFirstExpression(Expressions.DefinitionName);
    if (nameExpr === undefined) {
      nameExpr = node.findFirstExpression(Expressions.NamespaceSimpleName);
    }
    if (nameExpr === undefined) {
      return undefined;
    }
    const name = definitionToken(nameExpr);

    let qualifiedName = qualifiedNamePrefix || "";
    if (node.getFirstToken().getStr().toUpperCase() === "TYPES") {
      qualifiedName = qualifiedName + removeEscape(name.getStr());
      if (input.scope.getType() === ScopeType.ClassDefinition
          || input.scope.getType() === ScopeType.Interface) {
        qualifiedName = input.scope.getName() + "=>" + qualifiedName;
      }
    }

    let type = new BasicTypes(input).parseTable(node, qualifiedName);
    if (type === undefined) {
      return new TypedIdentifier(name, input.filename, new UnknownType("TableType, fallback"));
    }

    const keys = node.findAllExpressions(Expressions.TypeTableKey);
    TypeTable.checkUniqueness(keys, type);

    for (const tt of keys) {
      const error = TypeTableKey.runSyntax(tt, type);
      if (error) {
        type = error;
      }
    }

    return new TypedIdentifier(name, input.filename, type);
  }

  /** "VALUE IS INITIAL" is part of the type in DATA, STATICS and CONSTANTS, but a type and a field symbol have no value */
  public static checkNoValue(node: StatementNode, statement: string, input: SyntaxInput): void {
    this.checkNoAddition(node, "VALUE", "VALUE", statement, input);
  }

  /** "READ-ONLY" is part of the type in DATA and CLASS-DATA, it is only for attributes */
  public static checkNoReadOnly(node: StatementNode, statement: string, input: SyntaxInput): void {
    // three tokens, and READ is also in "TABLE FOR READ RESULT"
    this.checkNoAddition(node, "ONLY", "READ-ONLY", statement, input);
  }

  private static checkNoAddition(node: StatementNode, keyword: string, addition: string, statement: string, input: SyntaxInput): void {
    const type = node.findDirectExpression(Expressions.TypeTable) ?? node.findDirectExpression(Expressions.TypeStructure);
    const token = type?.findDirectTokenByText(keyword);
    if (token) {
      const message = addition + " is not possible in " + statement;
      input.issues.push(syntaxIssue(input, token, message));
    }
  }

  private static checkUniqueness(keys: readonly ExpressionNode[], type: AbstractType): void {
    for (const key of keys) {
      if (key.concatTokens().toUpperCase().startsWith("WITH UNIQUE EMPTY KEY")) {
        throw new Error("EMPTY KEY cannot be UNIQUE");
      }
    }

    // the primary key comes first, it is unnamed or named PRIMARY_KEY
    const first = keys[0];
    const keyName = first?.findDirectExpression(Expressions.Field)?.concatTokens().toUpperCase();
    if (type instanceof TableType
        && type.getAccessType() === TableAccessType.hashed
        && first !== undefined
        && (keyName === undefined || keyName === "PRIMARY_KEY")
        && first.concatTokens().toUpperCase().startsWith("WITH NON-UNIQUE ")) {
      throw new Error("HASHED tables cannot have NON-UNIQUE key");
    }
  }
}