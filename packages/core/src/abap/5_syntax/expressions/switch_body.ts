import {ExpressionNode} from "../../nodes";
import * as Expressions from "../../2_statements/expressions";
import {Source} from "./source";
import {checkParenthesizedOperand} from "../_parenthesized_operand";
import {RaiseMessage} from "../_raise_message";
import {CheckSyntaxKey, SyntaxInput, syntaxIssue} from "../_syntax_input";
import {AbstractType} from "../../types/basic/_abstract_type";
import {VoidType} from "../../types/basic";
import {Let} from "./let";
import {inferredType} from "./_substring";
import {Throw} from "./throw";
import {NewObject} from "./new_object";
import {resultLets, runResult} from "../_result_let";
import {isConstant} from "../_constant_operand";
import {ObjectOriented} from "../_object_oriented";
import {TokenNode} from "../../nodes";

export class SwitchBody {
  public static runSyntax(
    node: ExpressionNode | undefined,
    input: SyntaxInput,
    targetType?: AbstractType): AbstractType | undefined {
    if (node === undefined) {
      return;
    }

    RaiseMessage.checkThrows(node, input);

    // the LET bindings in front of the body are visible in the operand and in the results
    const first = node.getFirstChild();
    const leading = first instanceof ExpressionNode && first.get() instanceof Expressions.Let ? first : undefined;
    const scoped = Let.runSyntax(leading, input);

    // the LET bindings in front of a result are visible only in that result
    const lets = resultLets(node);

    const afterThen = node.findExpressionAfterToken("THEN");
    const thenSource = afterThen?.get() instanceof Expressions.Let
      ? [...lets.entries()].find(([, l]) => l === afterThen)?.[0]
      : afterThen;
    if (!(thenSource?.get() instanceof Expressions.Source)) {
      const message = "SwitchBody, unexpected";
      input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
      if (scoped === true) {
        input.scope.pop(node.getLastToken().getEnd());
      }
      return VoidType.get(CheckSyntaxKey);
    }
    for (const s of node.findDirectExpressions(Expressions.Source)) {
      checkParenthesizedOperand(s, input);
    }
    const then = thenSource;
    const type = runResult(then, lets, input, () => NewObject.reportWithoutTarget(then, targetType, input)
      ? VoidType.get(CheckSyntaxKey) : inferredType(Source.runSyntax(then, input, targetType), then));

    const operand = node.findDirectExpression(Expressions.Source);
    for (const s of node.findDirectExpressions(Expressions.Source)) {
      if (s === thenSource) {
        continue;
      } else if (s === operand) {
        // the operand gives # no type, "SWITCH #( COND #( ... ) WHEN 5 THEN 1 )"
        Source.runSyntax(s, input);
        continue;
      }
      runResult(s, lets, input, () => Source.runSyntax(s, input, targetType ?? type));
    }

    // the operands after WHEN and OR are constant, a literal or a constant
    let previous: string | undefined;
    for (const child of node.getChildren()) {
      if (child instanceof TokenNode) {
        previous = child.concatTokens().toUpperCase();
        continue;
      }
      if ((previous === "WHEN" || previous === "OR")
          && child.get() instanceof Expressions.Source
          && SwitchBody.isConstantOperand(child, input) === false) {
        const message = "The operand after WHEN must be a literal or a constant, \"" + child.concatTokens() + "\"";
        input.issues.push(syntaxIssue(input, child.getFirstToken(), message));
      }
      previous = undefined;
    }

    // the helper fields in front of a THROW are visible in its parameters
    for (const t of node.findDirectExpressions(Expressions.Throw)) {
      runResult(t, lets, input, () => Throw.runSyntax(t, input));
    }

    if (scoped === true) {
      input.scope.pop(node.getLastToken().getEnd());
    }

    return type;
  }

  /** A literal, also literals joined with "&", or a constant, also a component of a structured one.
   * Something that is not known is not reported */
  private static isConstantOperand(source: ExpressionNode, input: SyntaxInput): boolean {
    const children = source.getChildren();
    if (children.length !== 1) {
      return false;
    }
    const child = children[0];
    if (child.get() instanceof Expressions.Constant) {
      return true;
    } else if (!(child instanceof ExpressionNode) || !(child.get() instanceof Expressions.FieldChain)) {
      return false;
    }

    const chain = child.getChildren();
    const first = chain[0];
    if (chain.some(c => c.concatTokens() === "->")) {
      // a constant can also be reached through a reference, "ref->constant", not resolved here
      return true;
    }
    const plain = chain.slice(1).every(c => c.get() instanceof Expressions.ComponentName
      || c.get() instanceof Expressions.AttributeName
      || ["-", "=>"].includes(c.concatTokens()));
    if (plain === false) {
      // a field symbol, a dereference, an offset or length, a table expression
      return false;
    }

    if (first.get() instanceof Expressions.ClassName) {
      // constants are not listed among the attributes
      const def = input.scope.findObjectDefinition(first.concatTokens());
      return new ObjectOriented(input.scope).searchAttributeName(def, chain[2]?.concatTokens()) === undefined;
    } else if (first.get() instanceof Expressions.SourceField) {
      const found = input.scope.findVariable(first.concatTokens());
      return found === undefined || isConstant(found, {builtIn: true});
    }
    return false;
  }
}
