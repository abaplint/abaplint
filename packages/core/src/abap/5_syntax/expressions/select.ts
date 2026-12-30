import * as Expressions from "../../2_statements/expressions";
import {ExpressionNode} from "../../nodes";
import {CurrentScope} from "../_current_scope";
import {CharacterType, DateType, DecFloat16Type, DecFloat34Type, DecFloatType, FloatType, Integer8Type, IntegerType,
  IStructureComponent, ITableOptions, NumericType, PackedType, StringType, StructureType, TableKeyType, TableType, TimeType, UnknownType, VoidType} from "../../types/basic";
import {InlineData} from "./inline_data";
import {Target} from "./target";
import {SQLFrom} from "./sql_from";
import {SQLForAllEntries} from "./sql_for_all_entries";
import {ScopeType} from "../_scope_type";
import {SQLSource} from "./sql_source";
import {SQLCompare} from "./sql_compare";
import {DatabaseTableSource} from "./database_table";
import {AbstractType} from "../../types/basic/_abstract_type";
import {SQLOrderBy} from "./sql_order_by";
import {SQLHostVariables} from "./sql_host_variables";
import {Dynamic} from "./dynamic";
import {ReferenceType} from "../_reference";
import {SyntaxInput, syntaxIssue} from "../_syntax_input";
import {LanguageVersion, Release, releaseAtLeast} from "../../../version";
import {IEdit} from "../../../edit_helper";
import {checkDatabaseFields} from "./_check_database_fields";
import {Issue} from "../../../issue";
import {FieldChain} from "./field_chain";
import {WAt} from "../../1_lexer/tokens";
import {Table} from "../../../objects/table";
import {AbstractToken} from "../../1_lexer/tokens/abstract_token";
import {TypeUtils} from "../_type_utils";
import {columns} from "../_character_start";

type FieldList = {code: string, as: string, expression: ExpressionNode}[];
type DatabaseSourceInfo = {source: DatabaseTableSource, name: string, alias: string};
type FieldTypeLookup = (code: string) => AbstractType | undefined;
const isSimple = /^\w+$/;
// "alias~field"
const isQualified = /^\w+~\w+$/;
// SQL functions where the result has the same type as the first argument
const sameTypeAsFirstArgument = new Set(["UPPER", "LOWER", "LTRIM", "RTRIM"]);

export class Select {
  public static runSyntax(node: ExpressionNode, input: SyntaxInput, skipImplicitInto = false, selectLoop = false): void {
    const token = node.getFirstToken();

    let from = node.findDirectExpression(Expressions.SQLFrom);
    if (from === undefined) {
      // huh, sometimes the select expression is wrapped
      from = node.findFirstExpression(Expressions.SQLFrom);
    }
    const dbSources = from ? SQLFrom.runSyntax(from, input) : [];
    if (from === undefined) {
      const message = `Missing FROM`;
      input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
      return;
    }

    const fields = this.findFields(node);
    if (fields.length === 0
        && node.findDirectExpression(Expressions.SQLFieldListLoop) === undefined
        && node.findDirectExpression(Expressions.SQLAggregation) === undefined) {
      const message = `SELECT: fields missing`;
      input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
      return;
    }

    checkDatabaseFields(fields.map(field => field.code), dbSources, input, node.getFirstToken());
    this.checkInternalTableColumns(node, from, fields, input);

    const intoExpression = this.handleInto(node, input, fields, dbSources, from);

    const fae = node.findDirectExpression(Expressions.SQLForAllEntries);
    if (fae) {
      input.scope.push(ScopeType.OpenSQL, "SELECT", token.getStart(), input.filename);
      SQLForAllEntries.runSyntax(fae, input);
    }

    const targetTypes = new Map<ExpressionNode, AbstractType | undefined>();
    for (const t of node.findAllExpressions(Expressions.Target)) {
      targetTypes.set(t, Target.runSyntax(t, input));
    }
    this.checkStarIntoDeep(node, input, fields, dbSources, targetTypes);

    // check implicit into, the target field is implict equal to the table name
    if (skipImplicitInto === false
        && node.findDirectExpression(Expressions.SQLIntoTable) === undefined
        && node.findDirectExpression(Expressions.SQLIntoList) === undefined
        && node.findDirectExpression(Expressions.SQLIntoStructure) === undefined) {
      const fields = node.findFirstExpression(Expressions.SQLAggregation)?.concatTokens();
      const c = new RegExp(/^count\(\s*\*\s*\)$/, "i");
      if (fields === undefined || c.test(fields) === false) {
        let body = from?.findDirectExpression(Expressions.SQLFromBody);
        while (body) {
          const inner = body.findDirectExpression(Expressions.SQLFromBody);
          if (inner === undefined) {
            break;
          }
          body = inner;
        }
        const nameToken = body?.findDirectExpression(Expressions.SQLFromSource);
        if (nameToken) {
          // the work area is named after the database table, an alias "AS name" is not part of it
          const name = nameToken.findDirectExpression(Expressions.DatabaseTable)?.concatTokens() ?? nameToken.concatTokens();
          const found = input.scope.findVariable(name);
          if (found) {
            input.scope.addReference(nameToken.getFirstToken(), found, ReferenceType.DataWriteReference, input.filename);
          } else {
            const message = `Target variable ${name} not found in scope`;
            input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
            if (fae && input.scope.getType() === ScopeType.OpenSQL) {
              input.scope.pop(node.getLastToken().getEnd());
            }
            return;
          }
        }
      }
    }

    // OFFSET
    for (const s of node.findDirectExpressions(Expressions.SQLSource)) {
      SQLSource.runSyntax(s, input);
    }
    const upToWhere = node.findDirectExpression(Expressions.SQLCond);
    const isCloud = input.scope.getLanguageVersion() === LanguageVersion.Cloud;
    for (const up of node.findDirectExpressions(Expressions.SQLUpTo)) {
      // in classic Open SQL (INTO before WHERE) "UP TO" is allowed before INTO,
      // in strict Open SQL (INTO after WHERE) "UP TO" must be placed after INTO
      const intoAfterWhere = upToWhere !== undefined
        && intoExpression !== undefined
        && intoExpression.getFirstToken().getStart().isAfter(upToWhere.getFirstToken().getStart());
      if (intoExpression
          && this.isStrictMode(node, input)
          && (isCloud || (this.upToUsesHostVariable(up) && intoAfterWhere))
          && (selectLoop === false || isCloud)
          && from.getFirstToken().getStart().isBefore(up.getFirstToken().getStart())
          && up.getFirstToken().getStart().isBefore(intoExpression.getFirstToken().getStart())) {
        const message = `The addition "UP TO n ROWS" must only be placed after the INTO/APPENDING clause.`;
        input.issues.push(syntaxIssue(input, up.getFirstToken(), message, this.buildUpToRowsFix(node, input, up, intoExpression)));
      }
      for (const s of up.findDirectExpressions(Expressions.SQLSource)) {
        SQLSource.runSyntax(s, input);
      }
    }
    for (const fae of node.findDirectExpressions(Expressions.SQLForAllEntries)) {
      for (const s of fae.findDirectExpressions(Expressions.SQLSource)) {
        SQLSource.runSyntax(s, input);
      }
    }

    for (const s of node.findAllExpressions(Expressions.SQLCompare)) {
      SQLCompare.runSyntax(s, input, dbSources);
    }

    // "GROUP BY (name)", "CLIENT SPECIFIED (name)" and "CONNECTION (name)"
    const options = node.findDirectExpressions(Expressions.SQLOptions)
      .flatMap(o => o.findDirectExpressions(Expressions.DatabaseConnection));
    for (const o of [...options,
      ...node.findDirectExpressionsMulti([Expressions.SQLGroupBy, Expressions.SQLClient, Expressions.DatabaseConnection])]) {
      for (const d of o.findDirectExpressions(Expressions.Dynamic)) {
        Dynamic.runSyntax(d, input);
      }
    }
    // the field list and the select behind UNION, their conditions are part of the loop over SQLCompare above
    const others = [Expressions.SQLFieldList, Expressions.SQLFieldListLoop, Expressions.SQLFields,
      Expressions.SQLFieldsLoop, Expressions.SQLSetOp];
    for (const s of node.findDirectExpressionsMulti(others)) {
      SQLHostVariables.runSyntax(s, input, Expressions.SQLCompare);
    }

    const orderBy = node.findDirectExpression(Expressions.SQLOrderBy);
    if (orderBy) {
      SQLOrderBy.runSyntax(orderBy, input);

      const where = node.findDirectExpression(Expressions.SQLCond);
      if (intoExpression
          && where
          && intoExpression.getFirstToken().getStart().isBefore(orderBy.getFirstToken().getStart())
          && where.getFirstToken().getStart().isBefore(orderBy.getFirstToken().getStart())
          && where.getFirstToken().getStart().isBefore(intoExpression.getFirstToken().getStart())) {
        const message = `ORDER BY must be before INTO, after WHERE`;
        input.issues.push(syntaxIssue(input, orderBy.getFirstToken(), message));
      }

      if (fae) {
        this.checkForAllEntriesOrderBy(orderBy, fields, dbSources, input);
      }
    }

    if (this.isStrictMode(node, input)) {
      this.strictModeChecks(node, input);
    }

    // only pop the scope pushed by this SELECT, a subquery must not close the FOR ALL ENTRIES scope of the outer SELECT
    if (fae && input.scope.getType() === ScopeType.OpenSQL) {
      input.scope.pop(node.getLastToken().getEnd());
    }
  }

  /** SELECT * FROM dbtab INTO TABLE @itab, or INTO @wa: without CORRESPONDING FIELDS OF the row of a database table
   *  with a deep column, a string, is not assigned fragment by fragment, the target line must have its columns.
   *  Reported in strict mode, for one database table, when the target line has more or fewer columns. A column of a
 *  void type, the client, still counts as one, an .INCLUDE that cannot be resolved leaves the table unknown */
  private static checkStarIntoDeep(node: ExpressionNode,
                                   input: SyntaxInput,
                                   fields: FieldList,
                                   dbSources: DatabaseTableSource[],
                                   targetTypes: Map<ExpressionNode, AbstractType | undefined>): void {
    if (fields.length !== 1
        || fields[0].code !== "*"
        || dbSources.length !== 1
        || dbSources[0] === undefined
        || this.isStrictMode(node, input) === false) {
      return;
    }
    const into = node.findDirectExpression(Expressions.SQLIntoTable) ?? node.findDirectExpression(Expressions.SQLIntoStructure);
    if (into === undefined || into.findDirectTokenByText("CORRESPONDING") !== undefined) {
      return;
    }
    const targets = into.findDirectExpressions(Expressions.SQLTarget);
    const target = targets.length === 1 ? targets[0].findDirectExpression(Expressions.Target) : undefined;
    if (target === undefined || target.findFirstExpression(Expressions.InlineData) !== undefined) {
      return;
    }

    let type = targetTypes.get(target);
    if (into.get() instanceof Expressions.SQLIntoTable) {
      type = type instanceof TableType ? type.getRowType() : undefined;
    }
    const dbType = dbSources[0].parseType(input.scope.getRegistry());
    if (!(type instanceof StructureType)
        || !(dbType instanceof StructureType)
        || TypeUtils.isDeep(dbType) === false) {
      return;
    }

    if (columns(type).length !== columns(dbType).length) {
      const message = "The types for the database table and work area (or internal table) \""
        + target.concatTokens() + "\" are not compatible";
      input.issues.push(syntaxIssue(input, target.getFirstToken(), message));
    }
  }

  /** with FOR ALL ENTRIES only ORDER BY PRIMARY KEY is allowed, and only when the field list holds the primary key */
  private static checkForAllEntriesOrderBy(orderBy: ExpressionNode,
                                           fields: FieldList,
                                           dbSources: DatabaseTableSource[],
                                           input: SyntaxInput): void {
    if (orderBy.concatTokens().toUpperCase().replace(/\s+/g, " ") !== "ORDER BY PRIMARY KEY") {
      const message = `FOR ALL ENTRIES: only ORDER BY PRIMARY KEY is allowed`;
      input.issues.push(syntaxIssue(input, orderBy.getFirstToken(), message));
      return;
    }

    const source = dbSources.length === 1 ? dbSources[0] : undefined;
    if (!(source instanceof Table)) {
      return;
    }
    const selected = new Set<string>();
    for (const f of fields) {
      const code = f.code.includes("~") ? f.code.substring(f.code.indexOf("~") + 1) : f.code;
      if (isSimple.test(code) === false) {
        // "*", dynamic field lists, expressions
        return;
      }
      selected.add(code.toUpperCase());
    }

    const keys = source.listKeys(input.scope.getRegistry());
    const client = source.getClientField(input.scope.getRegistry());
    const missing = keys.filter(k => k !== client && selected.has(k.toUpperCase()) === false);
    if (missing.length > 0) {
      const message = `FOR ALL ENTRIES with ORDER BY PRIMARY KEY: the field list must contain the primary key, missing ${missing.join(", ").toLowerCase()}`;
      input.issues.push(syntaxIssue(input, orderBy.getFirstToken(), message));
    }
  }

  /** SELECT FROM @itab, the columns of the field list, GROUP BY and ORDER BY must be components of the line type */
  private static checkInternalTableColumns(node: ExpressionNode, from: ExpressionNode, fields: FieldList, input: SyntaxInput): void {
    const sources = from.findAllExpressions(Expressions.SQLFromSource);
    if (sources.length !== 1 || sources[0].getFirstToken().getStr() !== "@") {
      return;
    }
    const chain = sources[0].findDirectExpression(Expressions.FieldChain);
    if (chain === undefined || isSimple.test(chain.concatTokens()) === false) {
      return;
    }
    const type = input.scope.findVariable(chain.concatTokens())?.getType();
    if (!(type instanceof TableType)) {
      return;
    }
    const row = type.getRowType();
    if (!(row instanceof StructureType)) {
      // a table of an elementary type has the column TABLE_LINE, voided or unknown types are not checked
      return;
    }

    const alias = sources[0].findDirectExpression(Expressions.SQLAsName)?.concatTokens().toUpperCase();
    const check = (code: string, token: AbstractToken) => {
      let name = code.toUpperCase();
      if (name.includes("~")) {
        const prefix = name.substring(0, name.indexOf("~"));
        if (prefix !== alias && prefix !== chain.concatTokens().toUpperCase()) {
          return true;
        }
        name = name.substring(name.indexOf("~") + 1);
      }
      if (isSimple.test(name) && row.getComponentByName(name) === undefined) {
        input.issues.push(syntaxIssue(input, token, `Unknown column name ${name.toLowerCase()}`));
        return false;
      }
      return true;
    };

    for (const f of fields) {
      if (check(f.code, f.expression.getFirstToken()) === false) {
        return;
      }
    }
    const lists = [node.findDirectExpression(Expressions.SQLGroupBy), node.findDirectExpression(Expressions.SQLOrderBy)];
    for (const list of lists) {
      for (const name of list?.findAllExpressions(Expressions.SQLFieldName) || []) {
        if (name.getChildren().length === 1 && check(name.concatTokens(), name.getFirstToken()) === false) {
          return;
        }
      }
    }
  }

  private static upToUsesHostVariable(up: ExpressionNode): boolean {
    return up.findFirstExpression(Expressions.SQLSource)?.getFirstToken().getStr() === "@";
  }

  private static buildUpToRowsFix(node: ExpressionNode,
                                  input: SyntaxInput,
                                  up: ExpressionNode,
                                  intoExpression: ExpressionNode): IEdit {
    const tokens = node.getTokens();
    const upLast = up.getLastToken();
    const next = tokens[tokens.findIndex(t => t === upLast) + 1];
    const deleteEnd = next?.getStart() || upLast.getEnd();
    const range = {start: up.getFirstToken().getStart(), end: deleteEnd};

    return {
      [input.filename]: [
        {
          range: {start: intoExpression.getLastToken().getEnd(), end: intoExpression.getLastToken().getEnd()},
          newText: " " + up.concatTokens(),
        },
        {
          range,
          newText: "",
        },
      ],
    };
  }

  // there are multiple rules, but gotta start somewhere
  private static isStrictMode(node: ExpressionNode, input: SyntaxInput) {
    // strict OpenSQL is always required in the cloud language version
    if (input.scope.getLanguageVersion() === LanguageVersion.Cloud) {
      return true;
    }

    const into = node.findDirectExpressionsMulti([Expressions.SQLIntoList, Expressions.SQLIntoStructure, Expressions.SQLIntoTable])[0];
    const where = node.findDirectExpression(Expressions.SQLCond);

    // INTO is after WHERE
    if (into && where && into.getFirstToken().getStart().isAfter(where.getFirstToken().getStart())) {
      return true;
    }

    // FIELDS is used
    if (node.findFirstExpression(Expressions.SQLFields)) {
      return true;
    }

    // any field is escaped with @
    for (const source of node.findAllExpressions(Expressions.SQLSource)) {
      if (source.getFirstToken().getStr() === "@") {
        return true;
      }
    }

    // any INTO or APPENDING target is escaped with @
    for (const target of node.findAllExpressions(Expressions.SQLTarget)) {
      if (this.isEscapedTarget(target)) {
        return true;
      }
    }

    // comma used in FROM
    const fieldList = node.findFirstExpression(Expressions.SQLFieldList);
    if (fieldList && fieldList.findDirectTokenByText(",")) {
      return true;
    }

    return false;
  }

  private static strictModeChecks(node: ExpressionNode, input: SyntaxInput) {

    const sources = node.findAllExpressions(Expressions.SQLSource);
    for (const source of sources) {
      const first = source.getFirstChild();
      if (first?.get() instanceof Expressions.SQLAliasField) {
        continue;
      } else if (first?.getFirstToken().getStr() === "@") {
        continue;
      } else if (first?.getChildren()[0].get() instanceof Expressions.Constant) {
        continue;
      }
      const message = `SELECT: "${source.concatTokens()}" must be escaped with @ in strict mode`;
      input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
    }

    for (const target of node.findAllExpressions(Expressions.SQLTarget)) {
      if (this.isEscapedTarget(target) === false) {
        const message = `SELECT: "${target.concatTokens()}" must be escaped with @ in strict mode`;
        input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
      }
    }

    this.checkStrictListCommas(node, input);
  }

  /** in strict mode every list is separated by commas, also a list without any comma,
   *  which is the classic form: SELECT a b ... @lv, ORDER BY a b, GROUP BY a b */
  private static checkStrictListCommas(node: ExpressionNode, input: SyntaxInput) {
    const lists: {name: string, list: ExpressionNode | undefined}[] = [
      {name: "SELECT", list: node.findDirectExpression(Expressions.SQLFieldList)
        ?? node.findDirectExpression(Expressions.SQLFields)?.findDirectExpression(Expressions.SQLFieldList)},
      {name: "SELECT", list: node.findDirectExpression(Expressions.SQLFieldListLoop)},
      {name: "GROUP BY", list: node.findDirectExpression(Expressions.SQLGroupBy)},
      {name: "ORDER BY", list: node.findDirectExpression(Expressions.SQLOrderBy)},
    ];
    for (const {name, list} of lists) {
      if (list === undefined || list.findDirectTokenByText(",") !== undefined) {
        continue;
      }
      const elements = list.getChildren().filter(c => c.get() instanceof Expressions.SQLField
        || c.get() instanceof Expressions.SQLFieldName
        || c.get() instanceof Expressions.Constant);
      if (elements.length > 1) {
        const message = `${name}: the elements of the list must be separated by commas in strict mode`;
        input.issues.push(syntaxIssue(input, elements[1].getFirstToken(), message));
      }
    }
  }

  /** "@target", "@DATA(target)" and "NEW @target" */
  private static isEscapedTarget(target: ExpressionNode): boolean {
    return target.findDirectTokenByText("@") !== undefined;
  }

  /** an inline declaration cannot be the target of INTO or APPENDING CORRESPONDING FIELDS OF,
   *  the declaration is still made, so later reads give no follow-up errors */
  private static checkCorrespondingInline(into: ExpressionNode,
                                          inline: ExpressionNode | undefined,
                                          node: ExpressionNode,
                                          input: SyntaxInput): void {
    if (inline !== undefined && into.findDirectTokenByText("CORRESPONDING") !== undefined) {
      const message = "Inline declarations cannot be used together with INTO CORRESPONDING FIELDS OF";
      input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
    }
  }

  private static handleInto(node: ExpressionNode,
                            input: SyntaxInput,
                            fields: FieldList,
                            dbSources: DatabaseTableSource[],
                            from: ExpressionNode): ExpressionNode | undefined {
    const intoTable = node.findDirectExpression(Expressions.SQLIntoTable);
    if (intoTable) {
      const inline = intoTable.findFirstExpression(Expressions.InlineData);
      this.checkCorrespondingInline(intoTable, inline, node, input);
      if (inline) {
        InlineData.runSyntax(inline, input, this.buildTableType(fields, dbSources, input.scope, from));
      }
      return intoTable;
    }

    const intoStructure = node.findDirectExpression(Expressions.SQLIntoStructure);
    if (intoStructure) {
      const inlineList = intoStructure.findAllExpressions(Expressions.InlineData);
      this.checkCorrespondingInline(intoStructure, inlineList[0], node, input);
      if (inlineList.length === 1) {
        InlineData.runSyntax(inlineList[0], input, this.buildStructureType(fields, dbSources, input, from));
      } else {
        for (const inline of inlineList) {
          // todo, for now these are voided
          InlineData.runSyntax(inline, input, VoidType.get("SELECT_todo1"));
        }
      }
      return intoStructure;
    }

    const intoList = node.findDirectExpression(Expressions.SQLIntoList);
    if (intoList) {
      const isDynamic = fields.length === 1 && fields[0].expression.findDirectExpression(Expressions.Dynamic) !== undefined;
      const targets = intoList.findDirectExpressions(Expressions.SQLTarget);
      if (targets.length !== fields.length && isDynamic !== true) {
        const message = `number of fields selected vs list does not match`;
        input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
        return;
      }

      for (let i = 0; i < targets.length; i++) {
        const target = targets[i];
        const field = fields[i];

        const inline = target.findFirstExpression(Expressions.InlineData);
        if (inline) {
          if (isDynamic) {
            const message = `dynamic field list, inlining not possible`;
            input.issues.push(syntaxIssue(input, node.getFirstToken(), message));
            return;
          }

          let type: AbstractType = VoidType.get("SELECT_todo2");

          const sourceInfos = this.buildDatabaseSourceInfos(from, dbSources);
          const lookup: FieldTypeLookup = code => this.findFieldType(code, sourceInfos, input.scope);
          const column = this.findExpressionColumn(field, false);
          if (column) {
            type = this.inferColumnType(column, lookup, input.scope) || type;
          } else if (isSimple.test(field.code) || isQualified.test(field.code)) {
            type = lookup(field.code) || type;
          }

          InlineData.runSyntax(inline, input, type);
        }
      }
      return intoList;
    }

    return undefined;
  }

  private static countResultType(scope: CurrentScope): AbstractType {
    if (releaseAtLeast(scope.getRelease(), Release.v750)
        || scope.getOpenABAP()
        || scope.getLanguageVersion() === LanguageVersion.Cloud) {
      return new Integer8Type();
    } else {
      return IntegerType.get();
    }
  }

  private static buildStructureType(fields: FieldList,
                                    dbSources: DatabaseTableSource[],
                                    input: SyntaxInput,
                                    from: ExpressionNode): AbstractType | undefined {
    const scope = input.scope;
    if (fields.length === 1 && dbSources.length === 1) {
      // COUNT( * ) yields an integer regardless of the (possibly dynamic) table
      if (/^count\(\s*\*\s*\)$/i.test(fields[0].code)) {
        return this.countResultType(scope);
      }
      // a host variable yields its own type regardless of the table
      const hostType = this.findHostFieldType(fields[0], input);
      if (hostType) {
        return hostType;
      }
      const dbType = dbSources[0]?.parseType(scope.getRegistry());
      if (dbType === undefined) {
        const name = dbSources[0]?.getName() || "buildStructureTypeError";
        if (scope.getRegistry().inErrorNamespace(name) === true) {
          return new UnknownType("Select, " + name + " not found");
        } else {
          return VoidType.get(dbSources[0]?.getName());
        }
      }
      if (fields[0].code === "*") {
        return dbType;
      } else {
        if (dbType instanceof StructureType) {
          const field = dbType.getComponentByName(fields[0].code);
          if (field) {
            return field;
          } else if (fields[0].code === "COUNT(*)") {
            if (releaseAtLeast(scope.getRelease(), Release.v750)
                || scope.getOpenABAP()
                || scope.getLanguageVersion() === LanguageVersion.Cloud) {
              return new Integer8Type();
            } else {
              return IntegerType.get();
            }
          }
          const sourceInfos = this.buildDatabaseSourceInfos(from, dbSources);
          const lookup: FieldTypeLookup = code => this.findFieldType(code, sourceInfos, scope);
          const column = this.findExpressionColumn(fields[0], false);
          const type = column ? this.inferColumnType(column, lookup, scope)
            : isQualified.test(fields[0].code) ? lookup(fields[0].code) : undefined;
          if (type) {
            return type;
          }
          // todo: calculated values
          return VoidType.get("SELECT_todo11");
        } else {
          return VoidType.get("SELECT_todo10");
        }
      }
    } else if (dbSources.length === 1) {
      const dbType = dbSources[0]?.parseType(scope.getRegistry());
      if (dbType === undefined) {
        const name = dbSources[0]?.getName() || "buildStructureTypeError";
        if (scope.getRegistry().inErrorNamespace(name) === true) {
          return new UnknownType("Select, " + name + " not found");
        } else {
          return VoidType.get(dbSources[0]?.getName());
        }
      }
      if (!(dbType instanceof StructureType)) {
        return VoidType.get("SELECT_todo14");
      }
      if (this.allFieldsSupported(fields) === true) {
        const components = this.buildSingleSourceComponents(fields, from, dbSources, scope);
        if (components === undefined) {
          return VoidType.get("SELECT_todo9");
        }
        return new StructureType(components);
      }
      return VoidType.get("SELECT_todo12");
    } else {
      return VoidType.get("SELECT_todo13");
    }
  }

  private static buildTableType(fields: FieldList,
                                dbSources: DatabaseTableSource[],
                                scope: CurrentScope,
                                from: ExpressionNode) {
    const tableOptions: ITableOptions = {withHeader: false, keyType: TableKeyType.empty};

    if (dbSources.length > 1) {
      const sourceInfos = this.buildDatabaseSourceInfos(from, dbSources);
      if (fields.length === 1 && fields[0].code === "*") {
        const components: IStructureComponent[] = [];
        for (const info of sourceInfos) {
          const type = info.source?.parseType(scope.getRegistry());
          if (!(type instanceof StructureType)) {
            return VoidType.get("SELECT_todo3");
          }
          components.push({name: info.alias || info.name, type});
        }
        return new TableType(new StructureType(components), tableOptions, undefined);
      }

      const lookup: FieldTypeLookup = code => this.findFieldType(code, sourceInfos, scope);
      const components: IStructureComponent[] = [];
      for (const field of fields) {
        const column = this.findExpressionColumn(field);
        if (column) {
          components.push({name: field.as, type: this.inferColumnType(column, lookup, scope) || VoidType.get("SELECT_function")});
          continue;
        }
        const type = lookup(field.code);
        if (type === undefined) {
          return VoidType.get("SELECT_todo3");
        }
        const name = field.as || field.code.split("~").pop()!;
        components.push({name, type});
      }
      return new TableType(new StructureType(components), tableOptions, undefined);
    } else if (dbSources.length !== 1) {
      return VoidType.get("SELECT_todo3");
    }

    if (dbSources[0] === undefined) {
      // then its a voided table
      return new TableType(VoidType.get("SELECT_todo4"), tableOptions, undefined);
    }
    const dbType = dbSources[0].parseType(scope.getRegistry());
    if (!(dbType instanceof StructureType)) {
      return VoidType.get("SELECT_todo5");
    }

    if (fields.length === 1 && fields[0].code === "*") {
      return new TableType(dbType, tableOptions, undefined);
    }

    if (this.allFieldsSupported(fields) === true) {
      const components = this.buildSingleSourceComponents(fields, from, dbSources, scope);
      if (components === undefined) {
        return VoidType.get("SELECT_todo6");
      }
      return new TableType(new StructureType(components), tableOptions, undefined);
    }

    return VoidType.get("SELECT_todo7");
  }

  /** field names, or SQL function and aggregation columns with an alias */
  private static allFieldsSupported(fields: FieldList): boolean {
    return fields.every(f => isSimple.test(f.code) || isQualified.test(f.code) || this.findExpressionColumn(f) !== undefined);
  }

  /** returns undefined if a field is not found in the database table */
  private static buildSingleSourceComponents(fields: FieldList,
                                             from: ExpressionNode,
                                             dbSources: DatabaseTableSource[],
                                             scope: CurrentScope): IStructureComponent[] | undefined {
    const sourceInfos = this.buildDatabaseSourceInfos(from, dbSources);
    const lookup: FieldTypeLookup = code => this.findFieldType(code, sourceInfos, scope);
    const components: IStructureComponent[] = [];
    for (const field of fields) {
      const column = this.findExpressionColumn(field);
      if (column) {
        components.push({name: field.as, type: this.inferColumnType(column, lookup, scope) || VoidType.get("SELECT_function")});
        continue;
      }
      const type = lookup(field.code);
      if (type === undefined) {
        return undefined;
      }
      components.push({name: field.as || field.code.split("~").pop()!, type});
    }
    return components;
  }

  /** returns the type of the field list entry if it is a single ABAP host variable, "@var" or "@( var )" */
  private static findHostFieldType(field: FieldList[number], input: SyntaxInput): AbstractType | undefined {
    if (!(field.expression.get() instanceof Expressions.SQLField)) {
      return undefined;
    }
    const children = field.expression.getChildren().filter(c =>
      !(c.get() instanceof Expressions.SQLAsName) && c.concatTokens().toUpperCase() !== "AS");
    if (!(children[0]?.get() instanceof WAt)) {
      return undefined;
    }
    // "@var" has two children, "@( var )" has four, anything else is an expression
    const chain = children.length === 2 ? children[1] : children.length === 4 ? children[2] : undefined;
    if (!(chain instanceof ExpressionNode) || !(chain.get() instanceof Expressions.SimpleFieldChain2)) {
      return undefined;
    }
    // only resolve the type here, errors for the host variable are not reported by this lookup
    const issues: Issue[] = [];
    const type = FieldChain.runSyntax(chain, {...input, issues});
    // a generic host type cannot type the inline declaration, keep it voided
    if (issues.length > 0 || type === undefined || type.isGeneric()) {
      return undefined;
    }
    return type;
  }

  /** returns the SQLFunction or SQLAggregation node if the field list entry is a single call of one */
  private static findExpressionColumn(field: FieldList[number], requireAlias = true): ExpressionNode | undefined {
    if (requireAlias === true && field.as === "") {
      return undefined;
    } else if (field.expression.get() instanceof Expressions.SQLAggregation) {
      return field.expression;
    } else if (!(field.expression.get() instanceof Expressions.SQLField)) {
      return undefined;
    }
    const children = field.expression.getChildren().filter(c =>
      !(c.get() instanceof Expressions.SQLAsName) && c.concatTokens().toUpperCase() !== "AS");
    if (children.length === 1
        && children[0] instanceof ExpressionNode
        && (children[0].get() instanceof Expressions.SQLFunction || children[0].get() instanceof Expressions.SQLAggregation)) {
      return children[0];
    }
    return undefined;
  }

  /** infers the type of a SQL function or aggregation, returns undefined if not possible */
  private static inferColumnType(column: ExpressionNode, lookup: FieldTypeLookup, scope: CurrentScope): AbstractType | undefined {
    return column.get() instanceof Expressions.SQLAggregation
      ? this.inferAggregationType(column, lookup, scope)
      : this.inferFunctionType(column, lookup);
  }

  /** infers the result type of an aggregate function, returns undefined if not possible */
  private static inferAggregationType(node: ExpressionNode, lookup: FieldTypeLookup, scope: CurrentScope): AbstractType | undefined {
    const name = node.getFirstToken().getStr().toUpperCase();
    if (name === "COUNT") {
      return this.countResultType(scope);
    } else if (name !== "MAX" && name !== "MIN" && name !== "SUM" && name !== "AVG") {
      return undefined;
    }

    // without SQL expressions in the release the argument is the name of the field
    const fieldName = node.findDirectExpression(Expressions.SQLFieldName);
    const argument = node.findDirectExpression(Expressions.SQLFunctionInput);
    const type = fieldName ? lookup(fieldName.concatTokens().toUpperCase())
      : argument ? this.inferFunctionInputType(argument, lookup) : undefined;
    if (name !== "AVG") {
      // the result has the type of the argument
      return type;
    }
    return node.findDirectTokenByText("AS") ? this.averageCastType(node) : this.averageType(type);
  }

  /** AVG( field ), the result is of type FLTP, or a decimal floating point number if the field is one */
  private static averageType(type: AbstractType | undefined): AbstractType | undefined {
    if (type instanceof DecFloatType || type instanceof DecFloat16Type || type instanceof DecFloat34Type) {
      return type;
    } else if (type instanceof IntegerType || type instanceof PackedType || type instanceof FloatType) {
      return new FloatType();
    }
    return undefined;
  }

  /** AVG( field AS dtype ) */
  private static averageCastType(node: ExpressionNode): AbstractType | undefined {
    if (node.findDirectTokenByText("D16N")) {
      return new DecFloat16Type();
    } else if (node.findDirectTokenByText("D34N")) {
      return new DecFloat34Type();
    } else if (node.findDirectTokenByText("FLTP")) {
      return new FloatType();
    }
    // DEC, CURR and QUAN, the first input is the field
    const [length, decimals] = node.findDirectExpressions(Expressions.SQLFunctionInput).slice(1).map(e => e.concatTokens());
    if (/^\d+$/.test(length) === false || /^\d+$/.test(decimals) === false || parseInt(length, 10) === 0) {
      return undefined;
    }
    return new PackedType(Math.floor(parseInt(length, 10) / 2) + 1, parseInt(decimals, 10));
  }

  /** infers the result type of a SQL function, returns undefined if not possible */
  private static inferFunctionType(fn: ExpressionNode, lookup: FieldTypeLookup): AbstractType | undefined {
    const name = fn.getFirstToken().getStr().toUpperCase();
    const inputs = fn.findDirectExpressions(Expressions.SQLFunctionInput);
    if (inputs.length === 0) {
      return undefined;
    }

    if (name === "SUBSTRING" && inputs.length === 3) {
      const len = inputs[2].concatTokens();
      if (/^\d+$/.test(len) === false || parseInt(len, 10) <= 0) {
        return undefined;
      }
      const argType = this.inferFunctionInputType(inputs[0], lookup);
      if (argType instanceof StringType) {
        return argType;
      } else if (argType instanceof CharacterType
          || argType instanceof NumericType
          || argType instanceof DateType
          || argType instanceof TimeType) {
        return new CharacterType(parseInt(len, 10));
      }
      return undefined;
    } else if (sameTypeAsFirstArgument.has(name)) {
      const argType = this.inferFunctionInputType(inputs[0], lookup);
      if (argType instanceof CharacterType || argType instanceof StringType) {
        return argType;
      }
      return undefined;
    }

    return undefined;
  }

  private static inferFunctionInputType(input: ExpressionNode, lookup: FieldTypeLookup): AbstractType | undefined {
    const children = input.getChildren();
    if (children.length !== 1 || !(children[0] instanceof ExpressionNode)) {
      return undefined;
    }
    const child = children[0];
    if (child.get() instanceof Expressions.SQLFieldName || child.get() instanceof Expressions.SQLAliasField) {
      return lookup(child.concatTokens().toUpperCase());
    } else if (child.get() instanceof Expressions.SQLFunction) {
      return this.inferFunctionType(child, lookup);
    }
    return undefined;
  }

  private static buildDatabaseSourceInfos(from: ExpressionNode,
                                          dbSources: DatabaseTableSource[]): DatabaseSourceInfo[] {
    const fromSources = from.findAllExpressions(Expressions.SQLFromSource);
    return dbSources.map((source, index) => {
      const fromSource = fromSources[index];
      const name = fromSource?.findFirstExpression(Expressions.DatabaseTable)
        ?.getFirstToken().getStr().replace(/^\*/, "").toUpperCase() || "";
      const alias = fromSource?.findDirectExpression(Expressions.SQLAsName)?.concatTokens().toUpperCase() || "";
      return {source, name, alias};
    });
  }

  private static findFieldType(code: string,
                               sourceInfos: DatabaseSourceInfo[],
                               scope: CurrentScope): AbstractType | undefined {
    const separator = code.indexOf("~");
    const qualifier = separator >= 0 ? code.substring(0, separator) : undefined;
    const fieldName = separator >= 0 ? code.substring(separator + 1) : code;
    const candidates = qualifier === undefined
      ? sourceInfos
      : sourceInfos.filter(info => info.alias === qualifier || info.name === qualifier);

    for (const candidate of candidates) {
      let type = candidate.source?.parseType(scope.getRegistry());
      for (const component of fieldName.split("-")) {
        if (!(type instanceof StructureType)) {
          type = undefined;
          break;
        }
        type = type.getComponentByName(component);
      }
      if (type) {
        return type;
      }
    }
    return undefined;
  }

  private static findFields(node: ExpressionNode): FieldList {
    let expr = node.findFirstExpression(Expressions.SQLFieldList);
    // a single field can be wrapped in a nested SQLFieldList
    while (expr && expr.getChildren().length === 1 && expr.getFirstChild()?.get() instanceof Expressions.SQLFieldList) {
      expr = expr.getFirstChild() as ExpressionNode;
    }
    const ret = [];
    const columns = [Expressions.SQLField, Expressions.SQLFieldName, Expressions.Constant, Expressions.SQLAggregation];
    for (const field of expr?.findDirectExpressionsMulti(columns) || []) {
      let code = field.concatTokens().toUpperCase();
      const as = field.findDirectExpression(Expressions.SQLAsName)?.concatTokens() || "";
      if (as !== "") {
        code = code.replace(" AS " + as.toUpperCase(), "");
      }
      ret.push({code, as, expression: field});
    }

    if (ret.length === 0 && expr) {
      ret.push({code: expr.concatTokens(), as: "", expression: expr});
    }

    return ret;
  }
}
