import {Issue} from "../issue";
import {ABAPRule} from "./_abap_rule";
import {StatementNode, ExpressionNode, TokenNode, TokenNodeRegex} from "../abap/nodes";
import {Unknown, Comment, MacroContent, MacroCall, IStatement, NativeSQL} from "../abap/2_statements/statements/_statement";
import {Identifier} from "../abap/1_lexer/tokens";
import {IObject} from "../objects/_iobject";
import {Class} from "../objects";
import {BasicRuleConfig} from "./_basic_rule_config";
import * as Statements from "../abap/2_statements/statements";
import * as Expressions from "../abap/2_statements/expressions";
import {AbstractToken} from "../abap/1_lexer/tokens/abstract_token";
import {IRuleMetadata, RuleTag} from "./_irule";
import {DDIC} from "../ddic";
import {VirtualPosition} from "../virtual_position";
import {ABAPFile} from "../abap/abap_file";
import {EditDraft} from "../edit_helper";
import {IFile} from "../files/_ifile";

export enum KeywordCaseStyle {
  Upper = "upper",
  Lower = "lower",
}

export class KeywordCaseConf extends BasicRuleConfig {
  /** Case to enforce for keywords, identifiers are always checked as lower case */
  public style: KeywordCaseStyle = KeywordCaseStyle.Upper;
  /** Ignore global exception classes */
  public ignoreExceptions: boolean = true;
  /** Ignore the class name case in CLASS ... IMPLEMENTATION statements */
  public ignoreLowerClassImplmentationStatement: boolean = true;
  /** Ignore all statements inside global class definitions */
  public ignoreGlobalClassDefinition: boolean = false;
  /** Ignore all statements inside global interfaces */
  public ignoreGlobalInterface: boolean = false;
  /** Ignore the function module name case in FUNCTION statements */
  public ignoreFunctionModuleName: boolean = false;
  /** Ignore keywords in CLASS/ENDCLASS statements of a global class (and only in them, the rest is checked) */
  public ignoreGlobalClassBoundaries: boolean = false;

  /** A list of keywords to be ignored */
  public ignoreKeywords?: string[] = [];
  /** Maximum number of issues reported per file */
  public maxIssuesPerFile: number | undefined = 10;
}

class Skip {
  private readonly conf: KeywordCaseConf;
  private skip = false;
  private isGlobalClass = false;
  private isGlobalIf = false;

  public constructor(conf: KeywordCaseConf) {
    this.conf = conf;
  }

  public skipStatement(statement: StatementNode): boolean {
    const get = statement.get();
    if (get instanceof Unknown
      || get instanceof NativeSQL
      || get instanceof MacroContent
      || get instanceof MacroCall
      || statement.getFirstToken().getStart() instanceof VirtualPosition
      || get instanceof Comment) {
      return true;
    }

    if (this.conf.ignoreGlobalClassBoundaries) {
      const node = get;
      if (node instanceof Statements.Interface && statement.findFirstExpression(Expressions.ClassGlobal)) {
        this.isGlobalIf = true;
        return true;
      } else if (this.isGlobalIf === true && node instanceof Statements.EndInterface) {
        return true;
      }
      if (node instanceof Statements.ClassDefinition && statement.findFirstExpression(Expressions.ClassGlobal)) {
        this.isGlobalClass = true;
        return true;
      } else if (this.isGlobalClass === true
        && (node instanceof Statements.EndClass || node instanceof Statements.ClassImplementation)) {
        return true;
      }
    }

    if (this.conf.ignoreGlobalClassDefinition) {
      if (get instanceof Statements.ClassDefinition
        && statement.findFirstExpression(Expressions.ClassGlobal)) {
        this.skip = true;
        return true;
      } else if (this.skip === true && get instanceof Statements.EndClass) {
        this.skip = false;
        return true;
      } else if (this.skip === true) {
        return true;
      }
    }

    if (this.conf.ignoreGlobalInterface) {
      if (get instanceof Statements.Interface
        && statement.findFirstExpression(Expressions.ClassGlobal)) {
        this.skip = true;
        return true;
      } else if (this.skip === true && get instanceof Statements.EndInterface) {
        this.skip = false;
        return true;
      } else if (this.skip === true) {
        return true;
      }
    }

    return false;
  }
}

type TokenAndKeyword = {token: AbstractToken, keyword: boolean};

export class KeywordCase extends ABAPRule {
  private conf = new KeywordCaseConf();

  public getMetadata(): IRuleMetadata {
    return {
      key: "keyword_case",
      title: "Keyword case",
      shortDescription: `Checks that keywords have the same case. Non-keywords must be lower case.`,
      extendedInformation: `https://github.com/SAP/styleguides/blob/main/clean-abap/CleanABAP.md#use-your-teams-abap-formatter-settings`,
      tags: [RuleTag.Styleguide, RuleTag.SingleFile, RuleTag.Quickfix],
      badExample: `write 'hello world'.`,
      goodExample: `WRITE 'hello world'.`,
    };
  }

  public getConfig() {
    return this.conf;
  }

  public setConfig(conf: KeywordCaseConf) {
    this.conf = conf;
    if (this.conf === undefined) {
      this.conf = new KeywordCaseConf();
    }
    if (this.conf.style === undefined) {
      this.conf = new KeywordCaseConf();
    }
    if (this.conf.ignoreExceptions === undefined) {
      this.conf.ignoreExceptions = new KeywordCaseConf().ignoreExceptions;
    }
  }

  public runParsed(file: ABAPFile, obj: IObject) {
    const issues: Issue[] = [];
    const ddic = new DDIC(this.reg);
    const MAX_ISSUES = 100;

    if (this.conf.ignoreExceptions && obj instanceof Class) {
      const definition = obj.getClassDefinition();
      if (definition === undefined || ddic.isException(definition, obj)) {
        return [];
      }
    }

    let max = this.getConfig().maxIssuesPerFile;
    if (max === undefined || max < 1) {
      max = 10;
    }

    const skip = new Skip(this.getConfig());
    let prev: AbstractToken | undefined = undefined;
    for (const statement of file.getStatements()) {
      if (skip.skipStatement(statement) === true) {
        continue;
      }

      let result = this.traverse(statement, statement.get());
      if (result.length > 0) {
        if (prev && result[0].token.getStart().equals(prev.getStart())) {
          continue;
        }
        if (statement.getColon() !== undefined) {
          // if its a chained statement, go token by token
          result = [result[0]];
        }
        const issue = this.build(result, file);
        issues.push(issue);
        if (issues.length > MAX_ISSUES) {
          break;
        }
        prev = result[0].token;
      }

      if (issues.length >= max) {
        break;
      }
    }

    return issues;
  }

//////////////////

  private build(tokens: TokenAndKeyword[], file: IFile): Issue {
    const first = tokens[0];
    const firstToken = tokens[0].token;
    const lastToken = tokens[tokens.length - 1].token;
    const firstTokenValue = firstToken.getStr();

    let description: string;
    if (first.keyword === true) {
      description = `Keyword should be ${this.conf.style} case: "${firstTokenValue}"`;
    } else {
      description = `Identifiers should be lower case: "${firstTokenValue}"`;
    }

    const draft = new EditDraft(file);
    for (const token of tokens) {
      const str = token.token.getStr();
      const pos = token.token.getStart();
      if (token.keyword === true) {
        if (this.conf.style === KeywordCaseStyle.Lower) {
          draft.replace(pos, str.toLowerCase());
        } else {
          draft.replace(pos, str.toUpperCase());
        }
      } else {
        draft.replace(pos, str.toLowerCase());
      }
    }
    const fix = draft.toEdit();

    return Issue.atRange(
      file,
      firstToken.getStart(),
      lastToken.getEnd(),
      description,
      this.getMetadata().key,
      this.conf.severity,
      fix);
  }

  /** returns the tokens of the statement with the wrong case, and the text for them, without exceptions for some of the names */
  public findFixes(statement: StatementNode): Map<AbstractToken, string> {
    const ret = new Map<AbstractToken, string>();
    if (new Skip(this.conf).skipStatement(statement) === false) {
      for (const {token, keyword} of this.traverse(statement, statement.get(), true)) {
        const upper = keyword && this.conf.style === KeywordCaseStyle.Upper;
        ret.set(token, upper ? token.getStr().toUpperCase() : token.getStr().toLowerCase());
      }
    }
    return ret;
  }

  /** returns a list of tokens which violates the keyword_case rule */
  private traverse(s: StatementNode | ExpressionNode, parent: IStatement, strict = false): TokenAndKeyword[] {
    let ret: TokenAndKeyword[] = [];

    const children = s.getChildren();
    for (let i = 0; i < children.length; i++) {
      const child = children[i];

      if (child instanceof TokenNodeRegex) {
        const next = children[i + 1];

        if (strict === false && this.conf.ignoreLowerClassImplmentationStatement
          && parent instanceof Statements.ClassImplementation) {
          continue;
        }
        const str = child.get().getStr();
        const upper = str.toUpperCase();
        if (strict && this.isUnrecognizedKeyword(upper, next, parent)) {
          if (str !== upper) {
            ret.push({token: child.get(), keyword: true});
          }
          continue;
        }
        // todo, this is a hack, the parser should recongize OTHERS/TEXT as a keyword
        if (upper === "OTHERS" || (upper === "TEXT" && next?.concatTokens() === "-")) {
          continue;
        }
        if (this.conf.ignoreFunctionModuleName === true
          && parent instanceof Statements.FunctionModule && upper !== "FUNCTION") {
          continue;
        }
        // todo, this is a hack, the parser should recigize SCREEN as a keyword
        if (upper === "SCREEN"
            && (parent instanceof Statements.ModifyDatabase
              || parent instanceof Statements.ModifyInternal
              || parent instanceof Statements.Loop)) {
          continue;
        }
        if (str !== str.toLowerCase() && child.get() instanceof Identifier) {
          ret.push({token: child.get(), keyword: false});
        }
      } else if (child instanceof TokenNode) {
        const str = child.get().getStr();
        if (this.violatesRule(str) && child.get() instanceof Identifier) {
          ret.push({token: child.get(), keyword: true});
        }
      } else if (child instanceof ExpressionNode) {
        ret = ret.concat(this.traverse(child, parent, strict));
      } else {
        throw new Error("keyword_case, traverseStatement, unexpected node type");
      }
    }

    return ret;
  }

  /** keywords that are names for the parser */
  private isUnrecognizedKeyword(upper: string, next: StatementNode | ExpressionNode | TokenNode | undefined, parent: IStatement): boolean {
    return upper === "OTHERS"
      || (upper === "TEXT" && next?.concatTokens() === "-")
      || (upper === "SCREEN" && (parent instanceof Statements.ModifyDatabase
        || parent instanceof Statements.ModifyInternal
        || parent instanceof Statements.Loop));
  }

  public violatesRule(keyword: string): boolean {
    if (this.conf.ignoreKeywords && this.conf.ignoreKeywords.map(k => {return k.toUpperCase();}).includes(keyword.toUpperCase())) {
      return false;
    }
    if (this.conf.style === KeywordCaseStyle.Lower) {
      return keyword !== keyword.toLowerCase();
    } else if (this.conf.style === KeywordCaseStyle.Upper) {
      return keyword !== keyword.toUpperCase();
    }

    return false;
  }

}
