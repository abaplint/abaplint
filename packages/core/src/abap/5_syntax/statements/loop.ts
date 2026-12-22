import * as Expressions from "../../2_statements/expressions";
import {ExpressionNode, StatementNode, TokenNode} from "../../nodes";
import {VoidType, TableType, UnknownType, DataReference, AnyType, DataType, ITableKey, TableAccessType, StringType, StructureType, XStringType, IntegerType, Integer8Type} from "../../types/basic";
import {Target} from "../expressions/target";
import {Source} from "../expressions/source";
import {InlineData} from "../expressions/inline_data";
import {InlineFS} from "../expressions/inline_fs";
import {FSTarget} from "../expressions/fstarget";
import {ComponentCond} from "../expressions/component_cond";
import {Dynamic} from "../expressions/dynamic";
import {StatementSyntax} from "../_statement_syntax";
import {LoopGroupBy} from "../expressions/loop_group_by";
import {AbstractType} from "../../types/basic/_abstract_type";
import {SyntaxInput, syntaxIssue} from "../_syntax_input";
import {checkDataReferenceTyping, checkFieldSymbolTyping} from "../_typing_check";
import {Release, releaseAtLeast} from "../../../version";
import {isOptimizableForSortedKey} from "../_key_compare";
import {checkDynamicKeyNames, findDynamicKeyNames} from "../_using_key";

export class Loop implements StatementSyntax {
  public runSyntax(node: StatementNode, input: SyntaxInput): void {
    const loopTarget = node.findDirectExpression(Expressions.LoopTarget);

    let target = loopTarget?.findDirectExpression(Expressions.Target);
    const targetType = target ? Target.runSyntax(target, input) : undefined;
    if (target === undefined) {
      target = node.findDirectExpression(Expressions.FSTarget);
    }

    const write = loopTarget?.findDirectTokenByText("ASSIGNING") !== undefined;

    const sources = node.findDirectExpressions(Expressions.Source);
    let firstSource = node.findDirectExpression(Expressions.LoopSource)?.getFirstChild() as ExpressionNode | undefined;
    if (firstSource === undefined) {
      firstSource = sources[0];
    }
    // the table operand gives no type to "#", COND and SWITCH take the type of their first result
    let sourceType = firstSource ? Source.runSyntax(firstSource, input, undefined, write) : undefined;
    let rowType: AbstractType | undefined = undefined;

    const concat = node.concatTokens().toUpperCase();
    if (sourceType === undefined) {
      // if its a dynpro table control loop, then dont issue error
      if (concat !== "LOOP.") {
        const message = "No source type determined";
        input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
      }
    } else if (sourceType instanceof UnknownType) {
      const message = "Loop, not a table type, " + sourceType.getError();
      input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
      sourceType = VoidType.get("Loop, not a table type");
    } else if (sourceType instanceof TableType
        && target === undefined
        && sourceType.isWithHeader() === false
        && node.getChildren().length === 4) {
      const message = "Loop, no header line";
      input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
    } else if (!(sourceType instanceof TableType)
        && !(sourceType instanceof AnyType)
        && !(sourceType instanceof DataType)
        && !(sourceType instanceof VoidType)
        && concat.startsWith("LOOP AT GROUP ") === false) {
      const message = "Loop, not a table type";
      input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
    } else if (loopTarget === undefined
        && sourceType instanceof TableType
        && sourceType.isWithHeader() === false) {
      const message = "Loop, no header";
      input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
    }

    const targetConcat = loopTarget?.concatTokens().toUpperCase();
    const topType = sourceType; // todo: refactor topType vs sourceType vs rowType

    if (topType instanceof TableType
        && topType.getAccessType() === TableAccessType.hashed
        && node.findDirectTokenByText("USING") === undefined
        && (node.findDirectTokenByText("FROM") || node.findDirectTokenByText("TO"))) {
      const message = "Implicit or explicit index operation on hashed table is not possible";
      input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
      return;
    }

    if (sourceType instanceof TableType) {
      rowType = sourceType.getRowType();
    } else if (concat.startsWith("LOOP AT GROUP ")) {
      const unbound = LoopGroupBy.findUnboundGroup(firstSource, input);
      if (unbound !== undefined) {
        const message = `No group is bound to "${unbound}"`;
        input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
        return;
      }
      rowType = LoopGroupBy.findMemberType(firstSource, input);
    }
    if (rowType) {
      sourceType = rowType;
      if (targetConcat?.startsWith("REFERENCE INTO ")) {
        sourceType = new DataReference(sourceType);
        if (target && checkDataReferenceTyping(target, sourceType, targetType, input)) {
          return;
        }
      }
    }

    const cond = node.findDirectExpression(Expressions.ComponentCond);
    if (cond !== undefined) {
      ComponentCond.runSyntax(cond, input, rowType);
      if (Loop.checkStringOffset(cond, rowType, input) === true) {
        return;
      }
    }

    if (targetConcat?.startsWith("TRANSPORTING ")) {
      const message = Loop.checkTransportingNoFields(node);
      if (message !== undefined) {
        input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
        return;
      }
    }

    if (node.findDirectTokenByText("USING") !== undefined
        && cond !== undefined
        && topType instanceof TableType) {

      // https://github.com/abap2xlsx/abap2xlsx/issues/1341
      const keyName = node.findExpressionAfterToken("KEY");
      let key: ITableKey | undefined;
      const name = keyName?.get() instanceof Expressions.SimpleName ? keyName.getFirstToken().getStr().toUpperCase() : undefined;
      // it might be dynamic, in that case we cannot check anything; and
      // primary_key is the predefined name of the primary key every table has, it might also have an alias
      if (name !== undefined
          && name !== "PRIMARY_KEY"
          && name !== topType.getOptions().primaryKey?.alias?.toUpperCase()) {
        key = topType.findSecondaryKey(name);
        if (key === undefined) {
          const message = "Key " + keyName?.concatTokens() + " not found in table type";
          input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
          return;
        }

        if (cond.findDirectTokenByText("OR") !== undefined) {
          const message = "Loop, secondary key requires an optimizable WHERE, top-level OR not allowed";
          input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
          return;
        }

        if (key.type === TableAccessType.sorted && key.keyFields.length > 0) {
          // the first component of a sorted secondary key must be compared in a part of the condition
          // joined by AND, otherwise the WHERE cannot be optimized
          const first = key.keyFields[0].toUpperCase();
          if (isOptimizableForSortedKey(cond, first) === false) {
            const message = "Loop, WHERE cannot be optimized for secondary key " + name +
              ", key component " + first + " needs a comparison with =, <, <=, >, >=, BETWEEN or IS INITIAL joined by AND";
            input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
            return;
          }
        }

        if (!releaseAtLeast(input.scope.getRelease(), Release.v740sp02)) {
          const compares = cond.findAllExpressionsRecursive(Expressions.ComponentCompare).map(c => c.concatTokens().toUpperCase());
          for (const keyField of key.keyFields) {
            if (compares.find(c => c === keyField.toUpperCase() + " IS INITIAL") !== undefined) {
              const message = "Loop, key check with IS INITIAL cannot optimized before 7.40 SP02";
              input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
              return;
            }
          }
        }
      }
    }

    const inline = target?.findDirectExpression(Expressions.InlineData);
    if (inline) {
      InlineData.runSyntax(inline, input, sourceType);
    }

    const withStep = node.findDirectTokenByText("STEP") !== undefined;
    for (const s of sources) {
      if (s === firstSource) {
        continue;
      }
      const type = Source.runSyntax(s, input);
      if (withStep && Loop.checkIntegral(s, type, input) === true) {
        return;
      }
    }

    const inlinefs = target?.findDirectExpression(Expressions.InlineFS);
    if (inlinefs) {
      InlineFS.runSyntax(inlinefs, input, InlineFS.typeForTableRow(sourceType));
    } else {
      const fstarget = loopTarget?.findDirectExpression(Expressions.FSTarget);
      if (fstarget) {
        FSTarget.runSyntax(fstarget, input, InlineFS.typeForTableRow(sourceType));
        if (checkFieldSymbolTyping(fstarget, rowType, input)) {
          return;
        }
      }
    }

    const keyNames = findDynamicKeyNames(node);
    checkDynamicKeyNames(node, input);
    for (const t of node.findDirectExpressions(Expressions.Dynamic)) {
      if (keyNames.includes(t) === false) {
        Dynamic.runSyntax(t, input);
      }
    }

    const group = node.findDirectExpression(Expressions.LoopGroupBy);
    if (group) {
      LoopGroupBy.runSyntax(group, input, rowType, LoopGroupBy.findRepresentative(node));
    }

  }

  /** with STEP, a data object or literal after FROM, TO or STEP is expected to have an integral type,
   * an expression is converted to i */
  private static checkIntegral(source: ExpressionNode, type: AbstractType | undefined, input: SyntaxInput): boolean {
    const children = source.getChildren();
    if (children.length !== 1
        || !(children[0].get() instanceof Expressions.FieldChain || children[0].get() instanceof Expressions.Constant)
        || (children[0] instanceof ExpressionNode && children[0].findFirstExpression(Expressions.TableExpression) !== undefined)
        || type === undefined
        || type.isGeneric() === true
        || type instanceof VoidType
        || type instanceof UnknownType
        || type instanceof IntegerType
        || type instanceof Integer8Type) {
      return false;
    }
    const message = "Loop, " + source.concatTokens() + " is expected to be of an integral type (int1, int2, i or int8) when STEP is given";
    input.issues.push(syntaxIssue(input, source.getFirstToken(), message));
    return true;
  }

  /** returns the error message, the rule for WHERE is opposite for LOOP AT itab and LOOP AT GROUP */
  private static checkTransportingNoFields(node: StatementNode): string | undefined {
    const where = node.findDirectTokenByText("WHERE") !== undefined;

    // note: "group" can also be the name of an internal table, then it is part of the LoopSource expression
    const third = node.getChildren()[2];
    const memberLoop = third instanceof TokenNode && third.concatTokens().toUpperCase() === "GROUP";

    if (memberLoop === false) {
      return where ? undefined : "Loop, TRANSPORTING NO FIELDS only with WHERE";
    } else if (where) {
      return "Loop, TRANSPORTING NO FIELDS not possible with WHERE in LOOP AT GROUP";
    } else if (node.findDirectExpression(Expressions.LoopGroupBy) !== undefined) {
      return "Loop, TRANSPORTING NO FIELDS not possible with GROUP BY in LOOP AT GROUP";
    }
    return undefined;
  }

  /** a system refuses an offset or a length on a component of type string or xstring in the WHERE */
  private static checkStringOffset(cond: ExpressionNode, rowType: AbstractType | undefined, input: SyntaxInput): boolean {
    for (const compare of cond.findAllExpressions(Expressions.ComponentCompare)) {
      const chain = compare.findDirectExpression(Expressions.ComponentChainSimple);
      if (chain === undefined
          || (chain.findDirectExpression(Expressions.FieldOffset) === undefined
          && chain.findDirectExpression(Expressions.FieldLength) === undefined)) {
        continue;
      }
      let type: AbstractType | undefined = rowType;
      for (const child of chain.getChildren()) {
        if (child.get() instanceof Expressions.ComponentName) {
          const name = child.concatTokens();
          if (name.toUpperCase() !== "TABLE_LINE") {
            type = type instanceof StructureType ? type.getComponentByName(name) : undefined;
          }
        } else if (child.get() instanceof Expressions.Dereference || child.concatTokens() === "->") {
          type = undefined;
        }
      }
      if (type instanceof StringType || type instanceof XStringType) {
        const message = "Offsets or lengths cannot be specified for fields of type \"STRING\" or \"XSTRING\" in the current statement";
        input.issues.push(syntaxIssue(input, chain.getFirstToken(), message));
        return true;
      }
    }
    return false;
  }

}
