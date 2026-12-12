import * as Expressions from "../abap/2_statements/expressions";
import * as Statements from "../abap/2_statements/statements";
import * as Structures from "../abap/3_structures/structures";
import {ExpressionNode, StatementNode, StructureNode} from "../abap/nodes";
import {TypedIdentifier} from "../abap/types/_typed_identifier";
import {AbstractType} from "../abap/types/basic/_abstract_type";
import {ITableKey, TableType} from "../abap/types/basic";
import {Issue} from "../issue";
import {IObject} from "../objects/_iobject";
import {IRegistry} from "../_iregistry";
import {BasicRuleConfig} from "./_basic_rule_config";
import {IRule, IRuleMetadata} from "./_irule";
import {ObjectAnalysis, Procedure, dataSource, plainMove, targetType} from "./_procedure_analysis";

/** the exception classes a CATCH would name to handle a duplicate key, CX_SY_ITAB_DUPLICATE_KEY and its super classes */
const DUPLICATE_KEY_HANDLERS = new Set(["CX_ROOT", "CX_DYNAMIC_CHECK", "CX_SY_ITAB_ERROR", "CX_SY_ITAB_DUPLICATE_KEY"]);

export class UncatchableDuplicateKeyConf extends BasicRuleConfig {
}

export class UncatchableDuplicateKey implements IRule {
  private reg: IRegistry;
  private conf = new UncatchableDuplicateKeyConf();

  public getMetadata(): IRuleMetadata {
    return {
      key: "uncatchable_duplicate_key",
      title: "CATCH around a table assignment that can duplicate a unique key",
      shortDescription: `Reports a table assignment into a table with a unique key inside a TRY that catches the duplicate key`,
      extendedInformation: `An assignment of a whole internal table to a table with a unique primary or secondary key
ends in the runtime error ITAB_DUPLICATE_KEY when the source has two rows with the same key. For an assignment
this exception cannot be handled: a CATCH of cx_root, cx_dynamic_check, cx_sy_itab_error or
cx_sy_itab_duplicate_key around it is never reached. INSERT the rows one by one and check sy-subrc instead,
it is 4 for a duplicate.

Reported: target = source. inside the TRY block of a TRY with such a CATCH, when the target is a table with
a unique key and the source is a table that does not have a unique key with the same components.

Not reported: an assignment outside of a TRY, or in a TRY that catches other classes only, a target without a
unique key, a source with a unique key of the same components, a source or target whose type is not known,
and other statements that fill a table, like CORRESPONDING or VALUE with BASE.
Objects with syntax errors, macros or unknown statements are skipped.`,
      tags: [],
      badExample: `DATA lt_standard TYPE STANDARD TABLE OF i WITH EMPTY KEY.
DATA lt_sorted TYPE SORTED TABLE OF i WITH UNIQUE KEY table_line.
TRY.
    lt_sorted = lt_standard.
  CATCH cx_root.
ENDTRY.`,
      goodExample: `DATA lt_standard TYPE STANDARD TABLE OF i WITH EMPTY KEY.
DATA lt_sorted TYPE SORTED TABLE OF i WITH UNIQUE KEY table_line.
LOOP AT lt_standard INTO DATA(lv_row).
  INSERT lv_row INTO TABLE lt_sorted.
  IF sy-subrc <> 0.
    " duplicate
  ENDIF.
ENDLOOP.`,
    };
  }

  public getConfig() {
    return this.conf;
  }

  public setConfig(conf: UncatchableDuplicateKeyConf) {
    this.conf = conf;
  }

  public initialize(reg: IRegistry) {
    this.reg = reg;
    return this;
  }

  public run(obj: IObject): readonly Issue[] {
    const analysis = ObjectAnalysis.run(this.reg, obj);
    if (analysis === undefined) {
      return [];
    }

    const issues: Issue[] = [];
    const reported = new Set<StatementNode>();
    for (const procedure of analysis.procedures) {
      for (const structure of procedure.structure.findAllStructuresRecursive(Structures.Try)) {
        if (this.catchesDuplicateKey(structure) === false) {
          continue;
        }
        const body = structure.findDirectStructure(Structures.Body);
        for (const statement of body?.findAllStatementNodes() || []) {
          if (reported.has(statement) || this.isDuplicateKeyMove(procedure, statement) === false) {
            continue;
          }
          reported.add(statement);
          const message = "A duplicate of the unique key is the runtime error ITAB_DUPLICATE_KEY, the CATCH does not handle it,"
            + " INSERT the rows one by one and check sy-subrc";
          issues.push(Issue.atStatement(procedure.file, statement, message, this.getMetadata().key, this.conf.severity));
        }
      }
    }
    return issues;
  }

  private catchesDuplicateKey(structure: StructureNode): boolean {
    for (const catchStructure of structure.findDirectStructures(Structures.Catch)) {
      const names = catchStructure.findDirectStatements(Statements.Catch)[0]
        ?.findDirectExpressions(Expressions.ClassName).map(c => c.concatTokens().toUpperCase()) || [];
      if (names.some(n => DUPLICATE_KEY_HANDLERS.has(n))) {
        return true;
      }
    }
    return false;
  }

  private isDuplicateKeyMove(procedure: Procedure, statement: StatementNode): boolean {
    const move = plainMove(statement);
    if (move === undefined || move.operator !== "=") {
      return false;
    }
    const target = targetType(procedure, move.target);
    const source = this.sourceType(procedure, move.source);
    if (!(target instanceof TableType) || !(source instanceof TableType)) {
      return false;
    }
    const uniqueTarget = this.uniqueKeys(target);
    if (uniqueTarget.length === 0) {
      return false;
    }
    const uniqueSource = this.uniqueKeys(source);
    return uniqueTarget.some(t => uniqueSource.some(s => this.sameComponents(t, s)) === false);
  }

  /** the type of a plain field or field symbol, or of a chain of components and attributes */
  private sourceType(procedure: Procedure, source: ExpressionNode): AbstractType | undefined {
    const plain = dataSource(procedure, source);
    if (plain !== undefined) {
      return plain.type;
    }
    const chain = source.findDirectExpression(Expressions.FieldChain);
    const first = chain?.getChildren()[0];
    if (source.getChildren().length !== 1 || chain?.getChildren().length !== 1
        || !(first instanceof ExpressionNode) || !(first.get() instanceof Expressions.SourceFieldSymbol)) {
      return undefined;
    }
    const identifier = procedure.identifierAt(first.getFirstToken());
    return identifier instanceof TypedIdentifier ? identifier.getType() : undefined;
  }

  private uniqueKeys(type: TableType): ITableKey[] {
    const options = type.getOptions();
    return [options.primaryKey, ...options.secondary ?? []]
      .filter((k): k is ITableKey => k !== undefined && k.isUnique === true);
  }

  private sameComponents(first: ITableKey, second: ITableKey): boolean {
    const a = first.keyFields.map(f => f.toUpperCase()).sort();
    const b = second.keyFields.map(f => f.toUpperCase()).sort();
    return a.length === b.length && a.every((f, i) => f === b[i]);
  }

}
