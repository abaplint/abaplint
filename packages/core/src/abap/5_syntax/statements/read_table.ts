import * as Expressions from "../../2_statements/expressions";
import {ExpressionNode, StatementNode} from "../../nodes";
import {
  VoidType, TableType, IntegerType, DataReference, AnyType, UnknownType, StructureType,
  ObjectReferenceType, StringType, TableAccessType, TableKeyType, CharacterType, HexType, DataType,
} from "../../types/basic";
import {Source} from "../expressions/source";
import {InlineData} from "../expressions/inline_data";
import {Target} from "../expressions/target";
import {FSTarget} from "../expressions/fstarget";
import {ComponentCompareSimple} from "../expressions/component_compare_simple";
import {StatementSyntax} from "../_statement_syntax";
import {checkDynamicKeyNames, readDynamicNames} from "../_using_key";
import {AbstractType} from "../../types/basic/_abstract_type";
import {InlineFS} from "../expressions/inline_fs";
import {TypeUtils} from "../_type_utils";
import {SyntaxInput, syntaxIssue} from "../_syntax_input";
import {checkDataReferenceTyping, checkFieldSymbolTyping} from "../_typing_check";
import {BuiltIn} from "../_builtin";
import {BuiltInCall} from "../_builtin_call";
import {Release, releaseAtLeast} from "../../../version";
import {FieldLength} from "../expressions/field_length";
import {FieldOffset} from "../expressions/field_offset";
import {ComponentCond} from "../expressions/component_cond";
import {ComponentChain} from "../expressions/component_chain";
import {checkSecondaryKeyWhere, checkWhereStringOffset} from "../_itab_where";
import {removeEscape} from "../../4_file_information/_identifier";

export class ReadTable implements StatementSyntax {
  public runSyntax(node: StatementNode, input: SyntaxInput): void {
    if (checkDynamicKeyNames(node, input) === false) {
      return;
    }

    const concat = node.concatTokens().toUpperCase();
    const sources = node.findDirectExpressionsMulti([Expressions.Source, Expressions.SimpleSource2]);

    const firstSource = sources[0];
    const sourceType = firstSource ? Source.runSyntax(firstSource, input) : undefined;

    if (sourceType === undefined) {
      const message = "No source type determined, read table";
      input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
      return;
    } else if (sourceType instanceof UnknownType) {
      // do nothing, ok
    } else if (!(sourceType instanceof TableType) && !(sourceType instanceof VoidType)) {
      const message = "Read table, not a table type";
      input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
      return;
    }

    let rowType: AbstractType = sourceType;
    if (rowType instanceof TableType) {
      rowType = rowType.getRowType();
    }

    // TRANSPORTING NO FIELDS is a ReadTableTarget, next to it the statement can take another TRANSPORTING
    if (node.findDirectExpression(Expressions.ReadTableTarget)?.findDirectTokenByText("TRANSPORTING") !== undefined
        && node.findDirectTokenByText("TRANSPORTING") !== undefined) {
      const message = "READ TABLE, TRANSPORTING can only be specified once";
      input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
      return;
    }

    const components = node.findDirectExpression(Expressions.ComponentCompareSimple);
    if (components !== undefined) {
      ComponentCompareSimple.runSyntax(components, input, rowType);
      const keyMessage = this.checkKeyOperands(components, input);
      if (keyMessage !== undefined) {
        input.issues.push(syntaxIssue(input, node.getFirstToken(), keyMessage));
        return;
      }
      if (concat.includes(" WITH TABLE KEY ")) {
        const tableKeyMessage = this.checkTableKeyComplete(node, components, sourceType, firstSource.concatTokens(), input);
        if (tableKeyMessage !== undefined) {
          input.issues.push(syntaxIssue(input, components.getFirstToken(), tableKeyMessage));
          return;
        }
      }
    }

    // behind COMPARING, nothing is known about the components of a generic row type
    if (!(rowType instanceof AnyType)) {
      for (const attribute of node.findDirectExpressions(Expressions.ComponentAttribute)) {
        const type = ComponentChain.runSyntax(rowType, attribute, input);
        if (type instanceof DataType || type instanceof AnyType) {
          const message = "A generic reference cannot be dereferenced";
          input.issues.push(syntaxIssue(input, attribute.getFirstToken(), message));
          return;
        }
      }
    }

    const cond = node.findDirectExpression(Expressions.ComponentCond);
    if (cond !== undefined) {
      ComponentCond.runSyntax(cond, input, rowType);
      if (checkWhereStringOffset(cond, rowType, input) === true) {
        return;
      }
      if (sourceType instanceof TableType && node.findDirectTokenByText("USING") !== undefined) {
        const whereMessage = checkSecondaryKeyWhere(node, cond, sourceType, "READ TABLE", input);
        if (whereMessage !== undefined) {
          input.issues.push(syntaxIssue(input, node.getFirstToken(), whereMessage));
          return;
        }
      }
    }
    readDynamicNames(node, input);

    const indexSource = node.findExpressionAfterToken("INDEX");
    if (indexSource) {
      const indexType = Source.runSyntax(indexSource, input);
      if (new TypeUtils(input.scope).isAssignable(indexType, IntegerType.get()) === false) {
        const message = "READ TABLE, INDEX must be simple, got " + indexType?.constructor.name;
        input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
        return;
      } else if (sourceType instanceof TableType
          && sourceType.getAccessType() === TableAccessType.hashed
          && this.usesSecondaryIndex(node, sourceType) === false) {
        const message = "INDEX on hashed table not possible";
        input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
        return;
      } else if (sourceType instanceof TableType && sourceType.getAccessType() === TableAccessType.any) {
        const message = "Explicit or implicit index operations cannot be used on tables with types \"HASHED TABLE\" or \"ANY TABLE\"";
        input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
        return;
      }
    }

    const fromSource = node.findExpressionAfterToken("FROM");
    if (fromSource) {
      const fromType = Source.runSyntax(fromSource, input);
      if (new TypeUtils(input.scope).isAssignable(fromType, rowType) === false) {
        const message = "READ TABLE, FROM must be compatible";
        input.issues.push(syntaxIssue(input, fromSource.getFirstToken(), message));
        return;
      }
    }

    const afterKey = node.findExpressionAfterToken("KEY");
    for (const s of sources) {
      if (s === firstSource || s === indexSource || s === fromSource) {
        continue;
      }
      const type = Source.runSyntax(s, input);
      if (s === afterKey) {
        if (type instanceof StringType
            || (type instanceof TableType && type.isWithHeader() === false)
            || type instanceof ObjectReferenceType) {
          const message = "Key cannot be string or table or reference";
          input.issues.push(syntaxIssue(input, s.getFirstToken(), message));
          return;
        }
      }
    }

    const target = node.findDirectExpression(Expressions.ReadTableTarget);
    if (target) {
      const tableRowType = rowType;
      if (concat.includes(" REFERENCE INTO ")) {
        rowType = new DataReference(rowType);
      }

      const inline = target.findFirstExpression(Expressions.InlineData);
      const fst = target.findDirectExpression(Expressions.FSTarget);
      const t = target.findFirstExpression(Expressions.Target);
      if (inline) {
        InlineData.runSyntax(inline, input, rowType);
      } else if (fst) {
        FSTarget.runSyntax(fst, input, InlineFS.typeForTableRow(rowType));
        // with CASTING the row takes the type of the field symbol, the addition can also be separate from the target
        const casting = target.findDirectTokenByText("CASTING") !== undefined
          || node.findDirectTokenByText("CASTING") !== undefined;
        if (casting === false && checkFieldSymbolTyping(fst, tableRowType, input)) {
          return;
        }
      } else if (t) {
        const targetType = Target.runSyntax(t, input);
        if (new TypeUtils(input.scope).isAssignable(rowType, targetType) === false) {
          const message = "Incompatible types";
          input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
          return;
        } else if (concat.includes(" REFERENCE INTO ") && checkDataReferenceTyping(t, rowType, targetType, input)) {
          return;
        }
      }
    }

    // "NO" is a token of the statement only in TRANSPORTING NO FIELDS next to another target
    const targetKind = target?.getFirstToken().getStr().toUpperCase();
    if (targetKind === "ASSIGNING" || targetKind === "REFERENCE") {
      const addition = node.findDirectTokenByText("NO") !== undefined ? "TRANSPORTING NO FIELDS"
        : node.findDirectTokenByText("COMPARING") !== undefined ? "COMPARING" : undefined;
      if (addition !== undefined) {
        const message = "READ TABLE, " + addition + " cannot be used with " + (targetKind === "ASSIGNING" ? "ASSIGNING" : "REFERENCE INTO");
        input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
        return;
      }
    }

    if (target === undefined && concat.includes(" TRANSPORTING NO FIELDS ") === false) {
      // if sourceType is void, assume its with header
      if (sourceType instanceof TableType && sourceType.isWithHeader() === false) {
        const message = "READ TABLE, define INTO or TRANSPORTING NO FIELDS";
        input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
        return;
      }
    }

    if (input.scope.isAnyOO() && this.isWorkAreaNotFilled(node, target)) {
      const message = "READ TABLE, TRANSPORTING NO FIELDS cannot be used with INTO, except with COMPARING";
      input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
      return;
    }

    const transporting = node.findDirectExpression(Expressions.TransportingFields);
    if (transporting) {
      readDynamicNames(transporting, input);
    }
    if (transporting
        && !(rowType instanceof VoidType)
        && !(rowType instanceof UnknownType)
        && !(rowType instanceof AnyType)) {
      const fields = transporting.findDirectExpressions(Expressions.FieldSub)
        .map(f => removeEscape(f.concatTokens()))
        // the pseudo component table_line is the whole row, for any row type
        .filter(f => f.toUpperCase() !== "TABLE_LINE");
      if (fields.length > 0 && !(rowType instanceof StructureType)) {
        const message = "READ TABLE, source not structured";
        input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
        return;
      }
      for (const field of fields) {
        if (field.includes("-")) {
          // todo
          continue;
        }
        if (rowType instanceof StructureType && rowType.getComponentByName(field) === undefined) {
          const message = "READ TABLE, field " + field + " not found in source";
          input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
          return;
        }
      }
    }

  }

  // the work area of INTO has no use with TRANSPORTING NO FIELDS, unless COMPARING reads it; outside of
  // ABAP Objects this is expected to be tolerated
  private isWorkAreaNotFilled(node: StatementNode, target: ExpressionNode | undefined): boolean {
    // "NO" is a token of the statement only in TRANSPORTING NO FIELDS, behind COMPARING it is a FieldSub
    if (target?.getFirstToken().getStr().toUpperCase() !== "INTO"
        || node.findDirectTokenByText("NO") === undefined) {
      return false;
    }
    if (node.findDirectTokenByText("COMPARING") === undefined) {
      return true;
    }
    const compared = node.findDirectExpressionsMulti([Expressions.FieldSub, Expressions.ComponentAttribute])
      .map(f => f.concatTokens().toUpperCase());
    return compared.join(" ") === "NO FIELDS";
  }

  // with USING KEY and a sorted secondary key, INDEX is a row number in the index of that key, which a
  // hashed table has too; nothing is known about a dynamic key name
  private usesSecondaryIndex(node: StatementNode, tableType: TableType): boolean {
    if (node.findDirectTokenByText("USING") === undefined) {
      return false;
    }
    const keyName = node.findExpressionAfterToken("KEY");
    if (keyName?.get() instanceof Expressions.Dynamic) {
      return true;
    }
    return keyName !== undefined
      && tableType.findSecondaryKey(keyName.concatTokens())?.type === TableAccessType.sorted;
  }

  // WITH TABLE KEY is the access by a key, so it has to name every component of that key, a search by
  // a part of it is WITH KEY; only a key with known components is checked, not a default key
  private checkTableKeyComplete(node: StatementNode, components: ExpressionNode,
                                sourceType: AbstractType, tableName: string, input: SyntaxInput): string | undefined {
    if (!(sourceType instanceof TableType)) {
      return undefined;
    }
    const options = sourceType.getOptions();
    if (options.keyType === TableKeyType.default) {
      return undefined;
    }

    let keyName = "PRIMARY_KEY";
    if (node.findDirectTokenByText("COMPONENTS") !== undefined) {
      const name = node.findExpressionAfterToken("KEY");
      if (name === undefined || !(name.get() instanceof Expressions.Field)) {
        return undefined;
      }
      keyName = name.concatTokens().toUpperCase();
    }

    const key = keyName === "PRIMARY_KEY" || keyName === options.primaryKey?.alias?.toUpperCase()
      ? options.primaryKey
      : sourceType.findSecondaryKey(keyName);
    if (key === undefined || key.keyFields.length === 0) {
      return undefined;
    }

    if (components.findDirectExpression(Expressions.Dynamic) !== undefined) {
      return undefined;
    }
    const givenComponents = components.findDirectExpressions(Expressions.ComponentChainSimple);
    const given = new Set(givenComponents.map(c => c.concatTokens().toUpperCase().replace(/\s+/g, "")));
    const rowType = sourceType.getRowType();
    if (givenComponents.some(c => this.isCompleteTableLineSubstring(c, key.keyFields, rowType, input))) {
      return undefined;
    }
    const missing = key.keyFields.find(f => given.has(f.toUpperCase()) === false
      && givenComponents.some(c => this.isCompleteSubstringKeyField(c, f, rowType, input)) === false);
    if (missing === undefined) {
      return undefined;
    }
    return `Component "${missing.toUpperCase()}" of key "${keyName}" of table "${tableName.toUpperCase()}"`
      + " is not specified or is incomplete";
  }

  private isCompleteSubstringKeyField(component: ExpressionNode, keyField: string, rowType: AbstractType,
                                      input: SyntaxInput): boolean {
    const names = component.findDirectExpressions(Expressions.ComponentName);
    if (names.length !== 1 || names[0].concatTokens().toUpperCase() !== keyField.toUpperCase()) {
      return false;
    }

    const offsetNode = component.findDirectExpression(Expressions.FieldOffset);
    const lengthNode = component.findDirectExpression(Expressions.FieldLength);
    if (offsetNode === undefined && lengthNode === undefined) {
      return false;
    }
    const offset = offsetNode === undefined ? 0 : FieldOffset.runSyntax(offsetNode, input);
    if (offset !== 0) {
      return false;
    }

    const fieldType = keyField.toUpperCase() === "TABLE_LINE"
      ? rowType
      : rowType instanceof StructureType ? rowType.getComponentByName(keyField) : undefined;
    const fieldLength = fieldType instanceof CharacterType || fieldType instanceof HexType
      ? fieldType.getLength()
      : undefined;
    if (fieldLength === undefined) {
      return false;
    }
    if (lengthNode === undefined || FieldLength.isFull(lengthNode)) {
      return true;
    }
    return FieldLength.value(lengthNode, input) === fieldLength;
  }

  private isCompleteTableLineSubstring(component: ExpressionNode, keyFields: string[],
                                       rowType: AbstractType, input: SyntaxInput): boolean {
    if (!(rowType instanceof StructureType)) {
      return false;
    }
    const names = component.findDirectExpressions(Expressions.ComponentName);
    if (names.length !== 1 || names[0].concatTokens().toUpperCase() !== "TABLE_LINE") {
      return false;
    }
    const lengthNode = component.findDirectExpression(Expressions.FieldLength);
    if (lengthNode === undefined) {
      return false;
    }
    const offsetNode = component.findDirectExpression(Expressions.FieldOffset);
    const offset = offsetNode === undefined ? 0 : FieldOffset.runSyntax(offsetNode, input);
    if (offset !== 0) {
      return false;
    }

    const keyFieldSet = new Set(keyFields.map(f => f.toUpperCase()));
    const leadingComponents = rowType.getComponents().slice(0, keyFields.length);
    if (leadingComponents.length !== keyFields.length
        || leadingComponents.some(c => keyFieldSet.has(c.name.toUpperCase()) === false)
        || keyFields.some(f => leadingComponents.some(c => c.name.toUpperCase() === f.toUpperCase()) === false)) {
      return false;
    }

    let keyLength = 0;
    for (const c of leadingComponents) {
      if (c.type instanceof CharacterType || c.type instanceof HexType) {
        keyLength += c.type.getLength();
      } else {
        return false;
      }
    }
    if (FieldLength.isFull(lengthNode)) {
      return true;
    }
    const length = FieldLength.value(lengthNode, input);
    return length !== undefined && length >= keyLength;
  }

  // before 7.40 a WITH [TABLE] KEY operand is not an expression position, a built-in function from 7.02 on
  // is read as a functional method call there, "method TO_UPPER is unknown" on a system, while
  // functional methods and the older built-in functions like lines( ) are accepted
  private checkKeyOperands(node: ExpressionNode, input: SyntaxInput): string | undefined {
    if (input.scope.getOpenABAP() || releaseAtLeast(input.scope.getRelease(), Release.v740sp02)) {
      return undefined;
    }
    for (const operand of node.findDirectExpressionsMulti([Expressions.Source, Expressions.SimpleSource4])) {
      // a method of the same name hides the built-in function
      const call = BuiltInCall.fromSource(operand, input);
      const name = call === undefined ? undefined : BuiltInCall.callName(call);
      if (name === undefined || BuiltIn.methods[name.toUpperCase()]?.release === undefined) {
        continue;
      }
      return `Built-in function "${name}" cannot be a READ TABLE key operand before 7.40`;
    }
    return undefined;
  }

}
