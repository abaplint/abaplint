import {ExpressionNode} from "../../nodes";
import * as Expressions from "../../2_statements/expressions";
import {Source} from "./source";
import {checkParenthesizedOperand} from "../_parenthesized_operand";
import {AbstractType} from "../../types/basic/_abstract_type";
import {SyntaxInput} from "../_syntax_input";
import {CorrespondingLookup} from "../_corresponding_lookup";
import {StructureType, TableType} from "../../types/basic";
import {TypeUtils} from "../_type_utils";
import {checkCorrespondingOperands, checkDiscarding, checkRows, checkStructured, CorrespondingOperand} from "../_corresponding_operands";
import {CorrespondingMapping} from "../_corresponding_mapping";

export class CorrespondingBody {
  public static runSyntax(
    node: ExpressionNode | undefined,
    input: SyntaxInput,
    targetType: AbstractType | undefined): AbstractType | undefined {

    if (node === undefined) {
      return targetType;
    }

    const base = node.findDirectExpression(Expressions.CorrespondingBodyBase)?.findDirectExpression(Expressions.Source);
    if (base) {
      checkParenthesizedOperand(base, input);
      Source.runSyntax(base, input, targetType);
    }

    const issues = input.issues.length;
    const types: (AbstractType | undefined)[] = [];
    for (const s of node.findDirectExpressions(Expressions.Source)) {
      checkParenthesizedOperand(s, input);
      types.push(Source.runSyntax(s, input));
    }
    CorrespondingBody.mappingDefaults(node.findDirectExpression(Expressions.CorrespondingBodyMapping), input);

    if (node.findDirectTokenByText("FROM") !== undefined && types.length === 2) {
      new CorrespondingLookup(node, input).check(types[0], types[1], targetType);
    }

    if (input.issues.length === issues) {
      CorrespondingBody.operands(node, types[0], targetType, input);
    }
    if (input.issues.length === issues) {
      new CorrespondingMapping(node, input).check(types, targetType);
    }

    return targetType ? targetType : types.find(t => t !== undefined);
  }

  /** the table in front of FROM or the only source, and the target */
  private static operands(node: ExpressionNode, sourceType: AbstractType | undefined, targetType: AbstractType | undefined,
                          input: SyntaxInput): void {
    // "c2 = CORRESPONDING #( c2 )", the same elementary data object, is expected to be possible, unlike a reference
    if (sourceType === targetType && TypeUtils.isReference(sourceType) === false) {
      targetType = undefined;
      sourceType = sourceType instanceof StructureType || sourceType instanceof TableType ? sourceType : undefined;
    }

    const sourceNode = node.findDirectExpression(Expressions.Source)!;
    const source: CorrespondingOperand = {
      name: `"${sourceNode.concatTokens()}"`, token: sourceNode.getFirstToken(), type: sourceType};
    const target: CorrespondingOperand = {name: "the target", token: node.getFirstToken(), type: targetType};

    // with DEEP, two structures are expected to be possible
    if (node.findDirectTokenByText("DISCARDING") !== undefined
        && node.findDirectTokenByText("DEEP") === undefined
        && checkDiscarding(source, input)) {
      return;
    }

    // with a mapping rule or EXCEPT, a structure can be combined with a table, and an elementary source is possible
    const mapped = node.findDirectExpression(Expressions.CorrespondingBodyMapping) !== undefined
      || node.findDirectTokenByText("MAPPING") !== undefined
      || node.findDirectTokenByText("EXCEPT") !== undefined;
    if (mapped === false) {
      checkCorrespondingOperands(source, target, input);
    } else if (checkStructured(target, input) === false && node.findDirectTokenByText("FROM") !== undefined) {
      checkRows(source, target, input);
    }
  }

  /** the DEFAULT values of the mapping rules, "MAPPING t1 = DEFAULT val" */
  private static mappingDefaults(mapping: ExpressionNode | undefined, input: SyntaxInput): void {
    for (const child of mapping?.getChildren() || []) {
      if (child.get() instanceof Expressions.Source) {
        Source.runSyntax(child as ExpressionNode, input);
      } else if (child.get() instanceof Expressions.CorrespondingBodyMapping) {
        CorrespondingBody.mappingDefaults(child as ExpressionNode, input);
      }
    }
  }
}