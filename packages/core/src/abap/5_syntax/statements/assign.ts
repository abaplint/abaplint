import * as Expressions from "../../2_statements/expressions";
import {ExpressionNode, StatementNode, TokenNode} from "../../nodes";
import {Source} from "../expressions/source";
import {FSTarget} from "../expressions/fstarget";
import {AnyType, CharacterType, DataReference, GenericObjectReferenceType, ObjectReferenceType, VoidType} from "../../types/basic";
import {StatementSyntax} from "../_statement_syntax";
import {AbstractType} from "../../types/basic/_abstract_type";
import {Dynamic} from "../expressions/dynamic";
import {TypeUtils} from "../_type_utils";
import {SyntaxInput, syntaxIssue} from "../_syntax_input";
import {checkFieldSymbolTyping, hasGenericLengthFieldSymbol} from "../_typing_check";
import {LanguageVersion, Release, releaseAtLeast} from "../../../version";
import {allowEmptySubstring} from "../expressions/_substring";
import {TableExpression} from "../expressions/table_expression";

export class Assign implements StatementSyntax {
  // writable expressions only, of the constructor operators CAST with "->*", and no offset/length after a table expression
  private static checkMemoryArea(source: ExpressionNode | undefined, input: SyntaxInput): boolean {
    const first = source?.getFirstChild();
    if (!(first instanceof TokenNode)) {
      return TableExpression.checkOffsetInChain(input, source, "ASSIGN");
    }
    const operator = first.concatTokens().toUpperCase();
    if (["VALUE", "REF", "CONV", "COND", "SWITCH", "EXACT", "CORRESPONDING", "REDUCE", "FILTER"].includes(operator)
        && source?.findDirectExpression(Expressions.TypeNameOrInfer) !== undefined) {
      const message = "ASSIGN, constructor operator " + operator + " not possible as memory area";
      input.issues.push(syntaxIssue(input, first.getFirstToken(), message));
      return true;
    }
    return false;
  }

  public runSyntax(node: StatementNode, input: SyntaxInput): void {
    const assignSource = node.findDirectExpression(Expressions.AssignSource);
    const isComponent = assignSource?.getFirstChild()?.concatTokens().toUpperCase() === "COMPONENT";
    const sources: ExpressionNode[] = assignSource?.findDirectExpressionsMulti([Expressions.Source, Expressions.SimpleSource3]) || [];
    const theSource = sources[sources.length - 1];

    let sourceType: AbstractType | undefined;
    const firstAssign = assignSource?.getChildren()[0];
    const secondAssign = assignSource?.getChildren()[1];
    const thirdAssign = assignSource?.getChildren()[2];
    if (secondAssign?.concatTokens() === "=>" && firstAssign && thirdAssign?.get() instanceof Expressions.Dynamic) {
      const name = firstAssign.concatTokens();
      const found = input.scope.findClassDefinition(name) || input.scope.findVariable(name);
      if (found === undefined && input.scope.getDDIC().inErrorNamespace(name) && name.startsWith("(") === false) {
        const message = name + " not found, dynamic";
        input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
        return;
      }
      sourceType = VoidType.get("Dynamic");
    } else {
      if (isComponent === false && Assign.checkMemoryArea(theSource, input)) {
        return;
      }
      const sourceInput = theSource && isComponent === false ? allowEmptySubstring(input, theSource) : input;
      sourceType = Source.runSyntax(theSource, sourceInput, undefined, false, isComponent === false);
      if (secondAssign?.concatTokens() === "->"
          && thirdAssign?.get() instanceof Expressions.Dynamic
          && sourceType?.isGeneric() === true
          && !(sourceType instanceof DataReference)
          && !(sourceType instanceof ObjectReferenceType)
          && !(sourceType instanceof GenericObjectReferenceType)
          && !releaseAtLeast(input.scope.getRelease(), Release.v756)
          && input.scope.getLanguageVersion() !== LanguageVersion.Cloud
          && !input.scope.getOpenABAP()) {
        const message = `"${theSource.concatTokens()}" is not a reference variable`;
        input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
        return;
      }
    }

    if (assignSource?.getChildren().length === 5
        && isComponent) {
      const componentSource = sources[sources.length - 2];
      const componentType = Source.runSyntax(componentSource, input);
      if (new TypeUtils(input.scope).isAssignable(componentType, new CharacterType(30)) === false) {
        const message = "component name must be charlike";
        input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
        return;
      }
    }

    if (sourceType === undefined || assignSource?.findDirectExpression(Expressions.Dynamic)) {
      sourceType = AnyType.get();
    }
    for (const d of assignSource ? Dynamic.findOutsideTableExpressions(assignSource) : []) {
      Dynamic.runSyntax(d, input);
    }
    // CASTING TYPE (name) and CASTING LIKE (name)
    for (const d of node.findDirectExpressions(Expressions.Dynamic)) {
      Dynamic.runSyntax(d, input);
    }

    const target = node.findDirectExpression(Expressions.FSTarget);
    if (target) {
      if (isComponent) {
        FSTarget.runSyntax(target, input, AnyType.get());
      } else {
        FSTarget.runSyntax(target, input, sourceType);
        if (Assign.isTypingChecked(node, assignSource, input) && checkFieldSymbolTyping(target, sourceType, input)) {
          return;
        }
      }
    }

    for (const s of node.findAllExpressions(Expressions.Source)) {
      if (s === theSource) {
        continue;
      }
      Source.runSyntax(s, input);
    }

  }

  /** "ASSIGN dobj TO <fs> [ELSE UNASSIGN].", without CASTING, TYPE, RANGE or INCREMENT, and with a static data object,
   * no dynamic name, component, offset or length, assigns a data object that must fit the typing of the field symbol */
  private static isTypingChecked(node: StatementNode, assignSource: ExpressionNode | undefined, input: SyntaxInput): boolean {
    if (assignSource === undefined
        || assignSource.findFirstExpression(Expressions.Dynamic) !== undefined
        || assignSource.findFirstExpression(Expressions.FieldOffset) !== undefined
        || assignSource.findFirstExpression(Expressions.FieldLength) !== undefined
        || hasGenericLengthFieldSymbol(assignSource, input)) {
      return false;
    }
    for (const child of node.getChildren()) {
      if (child === assignSource || child.get() instanceof Expressions.FSTarget) {
        continue;
      }
      const text = child.concatTokens().toUpperCase();
      if (text !== "ASSIGN" && text !== "TO" && text !== "ELSE" && text !== "UNASSIGN" && text !== ".") {
        return false;
      }
    }
    return true;
  }
}
