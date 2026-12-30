import * as Expressions from "../../2_statements/expressions";
import {StatementNode} from "../../nodes";
import {Source} from "../expressions/source";
import {Target} from "../expressions/target";
import {InlineData} from "../expressions/inline_data";
import {AbstractType} from "../../types/basic/_abstract_type";
import {StatementSyntax} from "../_statement_syntax";
import {TypeUtils} from "../_type_utils";
import {SyntaxInput, syntaxIssue} from "../_syntax_input";
import {checkDataReferenceTyping} from "../_typing_check";
import {Dereference} from "../expressions/dereference";
import {AnyType, DataType, ObjectReferenceType, TableType} from "../../types/basic";
import {ExpressionNode, TokenNode} from "../../nodes";
import {declaredType} from "../_calculation_result";
import {checkBitCalculationAssignment} from "../_bit_arithmetic";
import {prepareExactStatement, setTargetOfExact} from "../_exact";
import {inlineAsSubstring} from "../_inline_substring";

export class Move implements StatementSyntax {
  public runSyntax(node: StatementNode, input: SyntaxInput): void {
    const targets = node.findDirectExpressions(Expressions.Target);
    const firstTarget = targets[0];

    let inline = firstTarget?.findDirectExpression(Expressions.InlineData);
    if (inline && inlineAsSubstring(inline, input)) {
      // "data(len) = ..." with data objects "data" and "len" is a substring, checked as a target below
      inline = undefined;
    }

    // "a = b = source" assigns the source to "b", and then "b" to "a"
    const lastTarget = targets[targets.length - 1];
    let targetType: AbstractType | undefined = undefined;
    let targetTypes: (AbstractType | undefined)[] = [];
    if (inline === undefined) {
      targetTypes = targets.map(t => Target.runSyntax(t, input));
      targetType = targetTypes[targetTypes.length - 1];
    }

    const source = node.findDirectExpression(Expressions.Source);
    if (inline === undefined) {
      setTargetOfExact(source, lastTarget, targetType, input);
    }
    const checkExact = prepareExactStatement(node, input);
    let sourceType = source ? Source.runSyntax(source, input, targetType) : undefined;
    if (sourceType === undefined) {
      const message = "No source type determined";
      input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
      return;
    }

    if (checkExact?.(sourceType, targetType)) {
      return;
    }

    if (inline === undefined
        && node.findDirectTokenByText("=") !== undefined
        && Move.isRefInferIntoGenericFieldSymbol(targets, source, targetType)) {
      const message = "REF #( ) cannot infer a type from a generic target, use REF data( ) or a named type";
      input.issues.push(syntaxIssue(input, source!.getFirstToken(), message));
      return;
    }

    if (lastTarget && Move.isCalculationAssignment(node)
        && (Source.reportNonNumericOperand(targetType, lastTarget, input)
          || Source.reportNonNumericOperand(sourceType, source!, input)
          || checkBitCalculationAssignment(source!, input))) {
      return;
    }

    if (node.findDirectExpression(Expressions.Dereference)) {
      sourceType = Dereference.runSyntax(node, sourceType, input);
    }

    if (inline) {
      // the length of a text symbol depends on the text pool, "DATA(x) = TEXT-abc." does not compile
      const sourceChildren = source?.getChildren() ?? [];
      if (sourceChildren.length === 1 && sourceChildren[0].get() instanceof Expressions.TextElement) {
        const message = `"${source!.concatTokens().toUpperCase()}" has a generic type that cannot be used for declarations`;
        input.issues.push(syntaxIssue(input, source!.getFirstToken(), message));
        return;
      }
      if (source !== undefined) {
        sourceType = declaredType(sourceType, source, input);
      }
      InlineData.runSyntax(inline, input, sourceType);
      targetType = sourceType;
    }

    // a deep line converts only into a line with the same fragment view, a flat source line into a deep target
    // line keeps the general message below
    if (inline === undefined
        && lastTarget !== undefined
        && sourceType instanceof TableType
        && TypeUtils.isDeep(sourceType.getRowType())
        && TypeUtils.isDeepLineMismatch(sourceType, targetType)) {
      const target = lastTarget.concatTokens().toUpperCase();
      const message = Move.isFunctionalCall(source)
        ? "The result type of the functional method cannot be converted into the type of " + target
        : "\"" + source!.concatTokens().toUpperCase() + "\" and \"" + target + "\" are not mutually convertible";
      input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
      return;
    }

    if (Move.isObjectCast(node, sourceType, targetType) === false
        && new TypeUtils(input.scope).isAssignableNew(sourceType, targetType, source) === false) {
      const message = "Incompatible types";
      input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
      return;
    }

    // a data reference takes only a reference to its static type, without a down cast
    if (inline === undefined
        && targets.length === 1
        && node.findDirectTokenByText("=") !== undefined
        && checkDataReferenceTyping(lastTarget, sourceType, targetType, input)) {
      return;
    }

    for (let i = targetTypes.length - 1; i > 0; i--) {
      if (new TypeUtils(input.scope).isAssignableNew(targetTypes[i], targetTypes[i - 1], undefined) === false) {
        const message = "Incompatible types";
        input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
        return;
      }
    }
  }

  /** "target ?= source" and "MOVE source ?TO target" with object references, whether the object fits is checked at runtime */
  private static isObjectCast(node: StatementNode, source: AbstractType | undefined, target: AbstractType | undefined): boolean {
    return (node.findDirectTokenByText("?=") !== undefined || node.findDirectTokenByText("?TO") !== undefined)
      && TypeUtils.withoutHeader(source) instanceof ObjectReferenceType
      && TypeUtils.withoutHeader(target) instanceof ObjectReferenceType;
  }

  /** the source is a single method call, "foo( )" or "lo->foo( )" */
  private static isFunctionalCall(source: ExpressionNode | undefined): boolean {
    const children = source?.getChildren() ?? [];
    const chain = children[0];
    if (children.length !== 1 || !(chain instanceof ExpressionNode) || !(chain.get() instanceof Expressions.MethodCallChain)) {
      return false;
    }
    const last = chain.getLastChild();
    return last instanceof ExpressionNode && last.get() instanceof Expressions.MethodCall;
  }

  /** "+=", "-=", "*=" and "/=" calculate with the target and the source */
  private static isCalculationAssignment(node: StatementNode): boolean {
    // the first two characters of the tokens directly in the statement, "+=" and "-=" are two tokens each
    let operator = "";
    for (const child of node.getChildren()) {
      if (child instanceof TokenNode) {
        operator += child.getFirstToken().getStr();
        if (operator.length >= 2) {
          break;
        }
      }
    }
    return /^[-+*\/]=/.test(operator);
  }

  /** target = REF #( ... ), with the single target being a field symbol typed "any" or "data",
   *  the type of REF # is inferred from the target, which is generic */
  private static isRefInferIntoGenericFieldSymbol(targets: readonly ExpressionNode[],
                                                  source: ExpressionNode | undefined,
                                                  targetType: AbstractType | undefined): boolean {
    if (targets.length !== 1 || source === undefined) {
      return false;
    } else if (!(targetType instanceof AnyType) && !(targetType instanceof DataType)) {
      return false;
    }

    const targetChildren = targets[0].getChildren();
    if (targetChildren.length !== 1 || !(targetChildren[0].get() instanceof Expressions.TargetFieldSymbol)) {
      return false;
    }

    const first = source.getFirstChild();
    if (!(first instanceof TokenNode) || first.getFirstToken().getStr().toUpperCase() !== "REF") {
      return false;
    }

    return source.findDirectExpression(Expressions.TypeNameOrInfer)?.concatTokens() === "#";
  }
}
