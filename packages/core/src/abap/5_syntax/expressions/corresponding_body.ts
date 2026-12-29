import {ExpressionNode, TokenNode} from "../../nodes";
import * as Expressions from "../../2_statements/expressions";
import {Source} from "./source";
import {checkParenthesizedOperand} from "../_parenthesized_operand";
import {AbstractType} from "../../types/basic/_abstract_type";
import {SyntaxInput, syntaxIssue} from "../_syntax_input";
import {Dash} from "../../1_lexer/tokens";
import {AnyType, CharacterType, DataType, StructureType, TableType, UnknownType, VoidType} from "../../types/basic";
import {TypeUtils} from "../_type_utils";
import {ComponentName} from "./component_name";
import {offsetLengthType} from "./_substring";
import {characterLikeLength} from "../_character_start";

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

    const types: (AbstractType | undefined)[] = [];
    for (const s of node.findDirectExpressions(Expressions.Source)) {
      checkParenthesizedOperand(s, input);
      types.push(Source.runSyntax(s, input));
    }
    CorrespondingBody.lookupPairs(node, types[0], types[1], input);

    CorrespondingBody.mappingDefaults(node.findDirectExpression(Expressions.CorrespondingBodyMapping), input);

    return targetType ? targetType : types.find(t => t !== undefined);
  }

  /** the pairs of "itab FROM lookup_tab USING s1 = t1 s2 = t2", a component of the lookup table is compared with one of
   * itab without conversion, so the types must be compatible. Unknown components are not reported here */
  private static lookupPairs(node: ExpressionNode, table: AbstractType | undefined, lookup: AbstractType | undefined,
                             input: SyntaxInput): void {
    const tableRow = table instanceof TableType ? table.getRowType() : undefined;
    const lookupRow = lookup instanceof TableType ? lookup.getRowType() : undefined;

    let compatible = true;
    let keyComponent: (ExpressionNode | TokenNode)[] = [];
    for (const child of node.getChildren()) {
      if (child.get() instanceof Expressions.ComponentName || child.get() instanceof Dash) {
        keyComponent.push(child);
      } else if (child instanceof ExpressionNode && child.get() instanceof Expressions.ComponentChain) {
        const keyType = CorrespondingBody.componentType(lookupRow, keyComponent, input);
        const type = CorrespondingBody.componentType(tableRow, child.getChildren(), input);
        if (new TypeUtils(input.scope).isComponentCompatible(type, keyType) === false) {
          const keyName = keyComponent.map(c => c.concatTokens()).join("");
          const message = `CORRESPONDING, the type of "${child.concatTokens()
          }" is not compatible with the type of "${keyName}" of the lookup table`;
          input.issues.push(syntaxIssue(input, child.getFirstToken(), message));
          compatible = false;
        }
        keyComponent = [];
      }
    }

    // only the rows of itab must be structured, the lookup table and the target can have elementary rows
    if (lookup !== undefined && compatible === true && CorrespondingBody.isKnownWithoutComponents(tableRow)) {
      const message = "CORRESPONDING, the row type of the table in front of FROM is not a structure";
      input.issues.push(syntaxIssue(input, node.findDirectExpression(Expressions.Source)!.getFirstToken(), message));
    }
  }

  private static isKnownWithoutComponents(row: AbstractType | undefined): boolean {
    return row !== undefined
      && !(row instanceof StructureType)
      && !(row instanceof VoidType)
      && !(row instanceof UnknownType)
      && !(row instanceof AnyType)
      && !(row instanceof DataType);
  }

  /** the type of a component of the row, "s-a" or "k+1(2)", undefined if not known */
  private static componentType(row: AbstractType | undefined, chain: readonly (ExpressionNode | TokenNode)[],
                               input: SyntaxInput): AbstractType | undefined {
    let type = row;
    for (let i = 0; i < chain.length; i++) {
      const child = chain[i];
      if (child.get() instanceof Expressions.ComponentName) {
        const dashed = ComponentName.findDashed(type, chain, i);
        if (dashed) {
          type = dashed.type;
          i = dashed.last;
        } else if (type instanceof StructureType) {
          type = type.getComponentByName(child.concatTokens());
        } else if (i > 0 || child.concatTokens().toUpperCase() !== "TABLE_LINE") {
          return undefined;
        }
      } else if (child instanceof ExpressionNode
          && (child.get() instanceof Expressions.FieldOffset || child.get() instanceof Expressions.FieldLength)) {
        // a part of a flat character-like structure is a character field
        const length = type instanceof StructureType ? characterLikeLength(type) : undefined;
        type = offsetLengthType(length ? new CharacterType(length) : type, child, chain, input);
        if (type instanceof StructureType) {
          return undefined;
        }
      } else if (child.concatTokens() !== "-") {
        return undefined;
      }
    }
    return type;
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