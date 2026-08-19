"""
Statistical utilities for DATA Management App
"""

import pandas as pd
import numpy as np
from scipy import stats
from factor_analyzer.factor_analyzer import calculate_kmo, calculate_bartlett_sphericity
from scipy.stats import entropy, chi2_contingency, fisher_exact
import warnings
warnings.filterwarnings('ignore')

# --- Seuils de détection pour l'analyse univariée uniquement -------------
# Au-delà de ce nombre de modalités distinctes, une variable qualitative
# devient illisible en graphique catégoriel (barres, anneau, treemap) : on
# bascule sur un nuage de mots plutôt que de tronquer excessivement.
# → Ajuste cette valeur si tu veux un seuil plus ou moins strict.
UNIVARIATE_HIGH_CARDINALITY_THRESHOLD = 50

# Longueur moyenne (en caractères) au-delà de laquelle on considère qu'il
# s'agit de texte libre plutôt que de modalités courtes (codes, noms de pays…).
UNIVARIATE_TEXT_AVG_LENGTH_THRESHOLD = 25

# Part de valeurs uniques au-delà de laquelle un texte long est presque
# toujours différent d'une ligne à l'autre (commentaires, réponses ouvertes).
UNIVARIATE_TEXT_UNIQUE_RATIO_THRESHOLD = 0.5

def detect_variable_type(series):
    """
    Detect if a variable is quantitative or qualitative
    Args:
        series: pandas Series  
    Returns:
        str: 'quantitative' or 'qualitative'
    """
    try:
        # Check if it's numeric
        if pd.api.types.is_numeric_dtype(series):
            # If numeric but few unique values, might be categorical
            unique_ratio = series.nunique() / len(series)
            if unique_ratio < 0.05 and series.nunique() < 20:
                return 'qualitative'
            return 'quantitative'
        # Check if it's boolean
        elif pd.api.types.is_bool_dtype(series):
            return 'qualitative'
        # Check if it's datetime
        elif pd.api.types.is_datetime64_any_dtype(series):
            return 'quantitative'  # Can be treated as quantitative for some analyses
        # Otherwise, it's categorical/qualitative
        else:
            return 'qualitative'
    except Exception as e:
        print(f"Erreur lors de la détection du type: {e}")
        return 'qualitative'  # Default to qualitative in case of error

def detect_univariate_variable_type(series):
    """
    Détection du type de variable POUR LA PAGE D'ANALYSE UNIVARIÉE UNIQUEMENT.

    Ajoute un troisième type 'texte' à la détection standard
    (detect_variable_type) pour les variables qualitatives qui ne sont plus
    vraiment analysables comme des catégories :
      - trop de modalités distinctes (ex. 200 pays) ;
      - texte libre, presque unique à chaque ligne (ex. commentaires).

    IMPORTANT : cette fonction n'affecte PAS detect_variable_type, qui reste
    utilisée telle quelle par le bivarié et le prétraitement. C'est un
    wrapper dédié, pour ne changer le comportement que sur l'univarié.

    Args:
        series: pandas Series
    Returns:
        str: 'quantitative', 'qualitative' ou 'texte'
    """
    base_type = detect_variable_type(series)
    if base_type != 'qualitative':
        return base_type

    try:
        non_null = series.dropna().astype(str)
        if len(non_null) == 0:
            return 'qualitative'

        unique_count = non_null.nunique()
        unique_ratio = unique_count / len(non_null)
        avg_length = non_null.str.len().mean()

        too_many_categories = unique_count > UNIVARIATE_HIGH_CARDINALITY_THRESHOLD
        looks_like_free_text = (
            avg_length > UNIVARIATE_TEXT_AVG_LENGTH_THRESHOLD
            and unique_ratio > UNIVARIATE_TEXT_UNIQUE_RATIO_THRESHOLD
        )

        if too_many_categories or looks_like_free_text:
            return 'texte'
        return 'qualitative'
    except Exception as e:
        print(f"Erreur lors de la détection du type textuel: {e}")
        return 'qualitative'

def get_textual_statistics(series):
    """
    Statistiques pour les variables 'texte' (forte cardinalité ou texte libre).

    On évite volontairement de renvoyer la répartition complète des
    modalités (contrairement à get_qualitative_statistics) : avec des
    centaines, voire des milliers de valeurs distinctes, ce serait à la fois
    inutile à lire et lourd à transmettre au frontend.

    Args:
        series: pandas Series
    Returns:
        dict: statistiques descriptives légères
    """
    try:
        non_null = series.dropna().astype(str)
        n = len(series)
        if len(non_null) == 0:
            return create_empty_textual_stats()

        unique_count = int(non_null.nunique())
        lengths = non_null.str.len()
        word_counts = non_null.str.split().str.len()

        top = non_null.value_counts().head(10)
        top_values = [
            {
                'value': str(label),
                'count': int(count),
                'percentage': round(float(count) / len(non_null) * 100, 2),
            }
            for label, count in top.items()
        ]

        return {
            'count': n,
            'valid_count': int(len(non_null)),
            'missing_count': int(series.isnull().sum()),
            'missing_percentage': float((series.isnull().sum() / n) * 100) if n else 0,
            'unique_count': unique_count,
            'unique_percentage': round(unique_count / len(non_null) * 100, 2),
            'avg_length': round(float(lengths.mean()), 1),
            'avg_word_count': round(float(word_counts.mean()), 1),
            'top_values': top_values,
        }
    except Exception as e:
        print(f"Erreur lors du calcul des statistiques textuelles: {e}")
        return create_empty_textual_stats()

def create_empty_textual_stats():
    """Dictionnaire vide de statistiques textuelles (cas d'erreur / colonne vide)."""
    return {
        'count': 0, 'valid_count': 0, 'missing_count': 0, 'missing_percentage': 0,
        'unique_count': 0, 'unique_percentage': 0,
        'avg_length': 0, 'avg_word_count': 0, 'top_values': [],
    }

def get_quantitative_statistics(series):
    """
    Calculate comprehensive statistics for quantitative variables
    Args:
        series: pandas Series with numeric data
    Returns:
        dict: Dictionary containing statistical measures
    """
    try:
        # Remove missing values for calculations
        clean_series = series.dropna()
        if len(clean_series) == 0:
            return create_empty_quant_stats()
        
        # Basic statistics
        stats_dict = {
            'count': len(series),
            'valid_count': len(clean_series),
            'missing_count': series.isnull().sum(),
            'missing_percentage': (series.isnull().sum() / len(series)) * 100,
            
            # Central tendency
            'mean': float(clean_series.mean()),
            'median': float(clean_series.median()),
            'mode': get_mode_value(clean_series),
            
            # Dispersion
            'std': float(clean_series.std()),
            'variance': float(clean_series.var()),
            'range': float(clean_series.max() - clean_series.min()),
            'coefficient_variation': float(clean_series.std() / clean_series.mean()) if clean_series.mean() != 0 else np.inf,
            
            # Quartiles
            'min': float(clean_series.min()),
            'q1': float(clean_series.quantile(0.25)),
            'q3': float(clean_series.quantile(0.75)),
            'max': float(clean_series.max()),
            'iqr': float(clean_series.quantile(0.75) - clean_series.quantile(0.25)),
            
            # Shape of distribution
            'skewness': float(clean_series.skew()),
            'kurtosis': float(clean_series.kurtosis()),
            
            # Additional percentiles
            'p5': float(clean_series.quantile(0.05)),
            'p95': float(clean_series.quantile(0.95)),
            'p10': float(clean_series.quantile(0.10)),
            'p90': float(clean_series.quantile(0.90)),
        }
        
        # Outliers detection (IQR method)
        q1, q3 = stats_dict['q1'], stats_dict['q3']
        iqr = stats_dict['iqr']
        lower_bound = q1 - 1.5 * iqr
        upper_bound = q3 + 1.5 * iqr
        
        outliers = clean_series[(clean_series < lower_bound) | (clean_series > upper_bound)]
        stats_dict['outliers_count'] = len(outliers)
        stats_dict['outliers_percentage'] = (len(outliers) / len(clean_series)) * 100
        
        # Normality tests (if enough data)
        if len(clean_series) >= 8:
            try:
                # Shapiro-Wilk test (for smaller samples)
                if len(clean_series) <= 5000:
                    shapiro_stat, shapiro_p = stats.shapiro(clean_series)
                    stats_dict['shapiro_stat'] = float(shapiro_stat)
                    stats_dict['shapiro_p_value'] = float(shapiro_p)
                    stats_dict['is_normal_shapiro'] = shapiro_p > 0.05
                
                # Kolmogorov-Smirnov test against normal distribution
                ks_stat, ks_p = stats.kstest(clean_series, 'norm', 
                                           args=(clean_series.mean(), clean_series.std()))
                stats_dict['ks_stat'] = float(ks_stat)
                stats_dict['ks_p_value'] = float(ks_p)
                stats_dict['is_normal_ks'] = ks_p > 0.05
                
            except Exception as e:
                print(f"Erreur dans les tests de normalité: {e}")
        
        return stats_dict
        
    except Exception as e:
        print(f"Erreur lors du calcul des statistiques quantitatives: {e}")
        return create_empty_quant_stats()

def get_qualitative_statistics(series):
    """
    Calculate comprehensive statistics for qualitative variables
    
    Args:
        series: pandas Series with categorical data
        
    Returns:
        dict: Dictionary containing statistical measures
    """
    try:
        # Basic counts
        stats_dict = {
            'count': len(series),
            'valid_count': series.count(),
            'missing_count': series.isnull().sum(),
            'missing_percentage': (series.isnull().sum() / len(series)) * 100,
            'unique_count': series.nunique(),
        }
        
        # Value counts and frequencies
        value_counts = series.value_counts().to_dict()
        frequencies = (series.value_counts(normalize=True) * 100).to_dict()
        
        stats_dict['value_counts'] = value_counts
        stats_dict['frequencies'] = frequencies
        
        # Mode (most frequent value)
        if len(value_counts) > 0:
            mode_value = max(value_counts.keys(), key=lambda k: value_counts[k])
            stats_dict['mode'] = mode_value
            stats_dict['mode_frequency'] = value_counts[mode_value]
            stats_dict['mode_percentage'] = frequencies[mode_value]
        else:
            stats_dict['mode'] = None
            stats_dict['mode_frequency'] = 0
            stats_dict['mode_percentage'] = 0
        
        # Diversity measures
        if len(value_counts) > 0:
            # Shannon entropy (measure of diversity)
            probabilities = np.array(list(frequencies.values())) / 100
            stats_dict['entropy'] = float(entropy(probabilities, base=2))
            
            # Gini index (measure of inequality)
            stats_dict['gini_index'] = calculate_gini_index(list(value_counts.values()))
            
            # Concentration ratio (percentage of top category)
            stats_dict['concentration'] = max(frequencies.values())
            
            # Simpson's diversity index
            stats_dict['simpson_index'] = calculate_simpson_index(list(value_counts.values()))
            
        else:
            stats_dict['entropy'] = 0
            stats_dict['gini_index'] = 0
            stats_dict['concentration'] = 0
            stats_dict['simpson_index'] = 0
        
        # Category distribution analysis
        if len(value_counts) > 0:
            sorted_counts = sorted(value_counts.values(), reverse=True)
            
            # Percentage of categories that represent 80% of data (Pareto principle)
            cumulative_percentage = 0
            pareto_categories = 0
            total_count = sum(sorted_counts)
            
            for count in sorted_counts:
                cumulative_percentage += (count / total_count) * 100
                pareto_categories += 1
                if cumulative_percentage >= 80:
                    break
            
            stats_dict['pareto_categories'] = pareto_categories
            stats_dict['pareto_percentage'] = (pareto_categories / len(value_counts)) * 100
        
        return stats_dict
        
    except Exception as e:
        print(f"Erreur lors du calcul des statistiques qualitatives: {e}")
        return create_empty_qual_stats()

def calculate_gini_index(values):
    """
    Calculate Gini index for measuring inequality in distribution
    
    Args:
        values: List of frequency values
        
    Returns:
        float: Gini index (0 = perfect equality, 1 = perfect inequality)
    """
    try:
        if not values or len(values) == 0:
            return 0
        
        # Sort values
        sorted_values = sorted(values)
        n = len(sorted_values)
        total = sum(sorted_values)
        
        if total == 0:
            return 0
        
        # Calculate Gini coefficient
        cumsum = np.cumsum(sorted_values)
        gini = (n + 1 - 2 * sum(cumsum) / total) / n
        
        return float(max(0, min(1, gini)))  # Ensure between 0 and 1
        
    except Exception as e:
        print(f"Erreur lors du calcul de l'index de Gini: {e}")
        return 0

def calculate_simpson_index(values):
    """
    Calculate Simpson's diversity index
    
    Args:
        values: List of frequency values
        
    Returns:
        float: Simpson's index (higher = more diverse)
    """
    try:
        if not values or len(values) == 0:
            return 0
        
        total = sum(values)
        if total == 0:
            return 0
        
        # Calculate Simpson's index: 1 - sum(pi^2)
        simpson = 1 - sum((count / total) ** 2 for count in values)
        
        return float(simpson)
        
    except Exception as e:
        print(f"Erreur lors du calcul de l'index de Simpson: {e}")
        return 0

def get_mode_value(series):
    """
    Get mode value handling multiple modes
    
    Args:
        series: pandas Series
        
    Returns:
        str or float: Mode value or description
    """
    try:
        mode_values = series.mode()
        
        if len(mode_values) == 0:
            return "Aucun mode"
        elif len(mode_values) == 1:
            return mode_values[0]
        elif len(mode_values) == len(series.unique()):
            return "Pas de mode (uniforme)"
        else:
            return f"Multimodal ({len(mode_values)} modes)"
            
    except Exception as e:
        print(f"Erreur lors du calcul du mode: {e}")
        return "Erreur"

def create_empty_quant_stats():
    """Create empty quantitative statistics dictionary"""
    return {
        'count': 0, 'valid_count': 0, 'missing_count': 0, 'missing_percentage': 0,
        'mean': None, 'median': None, 'mode': None,
        'std': None, 'variance': None, 'range': None, 'coefficient_variation': None,
        'min': None, 'q1': None, 'q3': None, 'max': None, 'iqr': None,
        'skewness': None, 'kurtosis': None,
        'p5': None, 'p95': None, 'p10': None, 'p90': None,
        'outliers_count': 0, 'outliers_percentage': 0
    }

def create_empty_qual_stats():
    """Create empty qualitative statistics dictionary"""
    return {
        'count': 0, 'valid_count': 0, 'missing_count': 0, 'missing_percentage': 0,
        'unique_count': 0, 'value_counts': {}, 'frequencies': {},
        'mode': None, 'mode_frequency': 0, 'mode_percentage': 0,
        'entropy': 0, 'gini_index': 0, 'concentration': 0, 'simpson_index': 0,
        'pareto_categories': 0, 'pareto_percentage': 0
    }

def analyze_variable_distribution(series, var_type=None):
    """
    Comprehensive analysis of a variable's distribution
    
    Args:
        series: pandas Series to analyze
        var_type: Variable type ('quantitative' or 'qualitative'), auto-detected if None
        
    Returns:
        dict: Complete analysis results
    """
    try:
        if var_type is None:
            var_type = detect_variable_type(series)
        
        analysis = {
            'variable_name': series.name,
            'type': var_type,
            'data_type': str(series.dtype),
            'sample_values': series.dropna().head(5).tolist(),
        }
        
        if var_type == 'quantitative':
            analysis['statistics'] = get_quantitative_statistics(series)
            analysis['recommendations'] = get_quantitative_recommendations(series, analysis['statistics'])
        else:
            analysis['statistics'] = get_qualitative_statistics(series)
            analysis['recommendations'] = get_qualitative_recommendations(series, analysis['statistics'])
        
        return analysis
        
    except Exception as e:
        print(f"Erreur lors de l'analyse de la variable {series.name}: {e}")
        return {
            'variable_name': series.name,
            'type': 'unknown',
            'error': str(e),
            'statistics': {},
            'recommendations': []
        }

def get_quantitative_recommendations(series, stats):
    """
    Generate recommendations for quantitative variables
    
    Args:
        series: pandas Series
        stats: Statistics dictionary
        
    Returns:
        list: List of recommendations
    """
    recommendations = []
    
    try:
        # Missing values
        if stats['missing_percentage'] > 5:
            recommendations.append({
                'type': 'warning',
                'message': f"⚠️ {stats['missing_percentage']:.1f}% de valeurs manquantes. Considérez l'imputation.",
                'priority': 'high'
            })
        
        # Outliers
        if stats['outliers_percentage'] > 10:
            recommendations.append({
                'type': 'info',
                'message': f"📊 {stats['outliers_percentage']:.1f}% de valeurs aberrantes détectées (méthode IQR).",
                'priority': 'medium'
            })
        
        # Skewness
        if abs(stats['skewness']) > 2:
            skew_type = "droite" if stats['skewness'] > 0 else "gauche"
            recommendations.append({
                'type': 'info',
                'message': f"📈 Distribution fortement asymétrique vers la {skew_type}. Transformation possible.",
                'priority': 'medium'
            })
        
        # Normality
        if 'is_normal_shapiro' in stats and not stats['is_normal_shapiro']:
            recommendations.append({
                'type': 'info',
                'message': "🔔 Distribution non normale (test de Shapiro-Wilk). Tests non-paramétriques recommandés.",
                'priority': 'low'
            })
        
        # Coefficient of variation
        if stats['coefficient_variation'] > 1:
            recommendations.append({
                'type': 'info',
                'message': f"📏 Forte variabilité relative (CV = {stats['coefficient_variation']:.2f}).",
                'priority': 'low'
            })
        
        # Range
        if stats['range'] == 0:
            recommendations.append({
                'type': 'warning',
                'message': "⚠️ Variable constante (étendue = 0). Peu d'intérêt pour l'analyse.",
                'priority': 'high'
            })
        
    except Exception as e:
        print(f"Erreur lors de la génération des recommandations quantitatives: {e}")
    
    return recommendations

def get_qualitative_recommendations(series, stats):
    """
    Generate recommendations for qualitative variables
    
    Args:
        series: pandas Series
        stats: Statistics dictionary
        
    Returns:
        list: List of recommendations
    """
    recommendations = []
    
    try:
        # Missing values
        if stats['missing_percentage'] > 5:
            recommendations.append({
                'type': 'warning',
                'message': f"⚠️ {stats['missing_percentage']:.1f}% de valeurs manquantes.",
                'priority': 'high'
            })
        
        # Too many categories
        if stats['unique_count'] > 50:
            recommendations.append({
                'type': 'warning',
                'message': f"🏷️ Beaucoup de catégories ({stats['unique_count']}). Regroupement recommandé.",
                'priority': 'medium'
            })
        
        # High concentration
        if stats['concentration'] > 90:
            recommendations.append({
                'type': 'info',
                'message': f"📊 Forte concentration: {stats['concentration']:.1f}% dans une catégorie.",
                'priority': 'low'
            })
        
        # Low diversity
        if stats['entropy'] < 1 and stats['unique_count'] > 2:
            recommendations.append({
                'type': 'info',
                'message': "📉 Faible diversité des catégories (entropie faible).",
                'priority': 'low'
            })
        
        # Pareto principle
        if stats['pareto_percentage'] < 20:
            recommendations.append({
                'type': 'info',
                'message': f"📈 Principe de Pareto: {stats['pareto_categories']} catégories représentent 80% des données.",
                'priority': 'low'
            })
        
        # Single category dominance
        if stats['unique_count'] == 1:
            recommendations.append({
                'type': 'warning',
                'message': "⚠️ Variable constante (une seule catégorie). Peu d'intérêt pour l'analyse.",
                'priority': 'high'
            })
        
    except Exception as e:
        print(f"Erreur lors de la génération des recommandations qualitatives: {e}")
    
    return recommendations

def get_correlation_analysis(df, method='pearson'):
    """
    Calculate correlation matrix for numeric variables
    
    Args:
        df: pandas DataFrame
        method: Correlation method ('pearson', 'spearman', 'kendall')
        
    Returns:
        dict: Correlation analysis results
    """
    try:
        # Select only numeric columns
        numeric_cols = df.select_dtypes(include=[np.number]).columns.tolist()
        
        if len(numeric_cols) < 2:
            return {
                'error': 'Au moins 2 variables numériques nécessaires pour l\'analyse de corrélation',
                'correlation_matrix': None,
                'strong_correlations': [],
                'weak_correlations': []
            }
        
        # Calculate correlation matrix
        corr_matrix = df[numeric_cols].corr(method=method)
        
        # Find strong and weak correlations
        strong_correlations = []
        weak_correlations = []
        
        for i in range(len(corr_matrix.columns)):
            for j in range(i+1, len(corr_matrix.columns)):
                var1 = corr_matrix.columns[i]
                var2 = corr_matrix.columns[j]
                corr_value = corr_matrix.iloc[i, j]
                
                if not np.isnan(corr_value):
                    corr_info = {
                        'var1': var1,
                        'var2': var2,
                        'correlation': float(corr_value),
                        'abs_correlation': abs(float(corr_value)),
                        'strength': classify_correlation_strength(abs(corr_value)),
                        'direction': 'positive' if corr_value > 0 else 'negative'
                    }
                    
                    if abs(corr_value) >= 0.7:
                        strong_correlations.append(corr_info)
                    elif abs(corr_value) <= 0.3:
                        weak_correlations.append(corr_info)
        
        # Sort by absolute correlation value
        strong_correlations.sort(key=lambda x: x['abs_correlation'], reverse=True)
        weak_correlations.sort(key=lambda x: x['abs_correlation'])
        
        return {
            'correlation_matrix': corr_matrix,
            'method': method,
            'strong_correlations': strong_correlations[:10],  # Top 10
            'weak_correlations': weak_correlations[:10],  # Bottom 10
            'numeric_variables': numeric_cols,
            'total_pairs': len(strong_correlations) + len(weak_correlations)
        }
        
    except Exception as e:
        print(f"Erreur lors de l'analyse de corrélation: {e}")
        return {
            'error': str(e),
            'correlation_matrix': None,
            'strong_correlations': [],
            'weak_correlations': []
        }

def classify_correlation_strength(abs_corr):
    """
    Classify correlation strength based on absolute value
    
    Args:
        abs_corr: Absolute correlation value
        
    Returns:
        str: Strength classification
    """
    if abs_corr >= 0.9:
        return 'très forte'
    elif abs_corr >= 0.7:
        return 'forte'
    elif abs_corr >= 0.5:
        return 'modérée'
    elif abs_corr >= 0.3:
        return 'faible'
    else:
        return 'très faible'

def detect_data_quality_issues(df):
    """
    Detect potential data quality issues in the dataset
    
    Args:
        df: pandas DataFrame
        
    Returns:
        dict: Data quality report
    """
    try:
        issues = []
        
        for column in df.columns:
            series = df[column]
            col_issues = []
            
            # Missing values
            missing_pct = (series.isnull().sum() / len(series)) * 100
            if missing_pct > 50:
                col_issues.append(f"⚠️ {missing_pct:.1f}% de valeurs manquantes")
            
            # Duplicate values for numeric columns
            if pd.api.types.is_numeric_dtype(series):
                duplicate_pct = (series.duplicated().sum() / len(series)) * 100
                if duplicate_pct > 95:
                    col_issues.append(f"📋 {duplicate_pct:.1f}% de valeurs dupliquées")
            
            # Constant values
            if series.nunique() == 1:
                col_issues.append("🔒 Variable constante")
            
            # Outliers for numeric columns
            if pd.api.types.is_numeric_dtype(series) and series.nunique() > 10:
                clean_series = series.dropna()
                if len(clean_series) > 0:
                    q1, q3 = clean_series.quantile([0.25, 0.75])
                    iqr = q3 - q1
                    outliers = clean_series[
                        (clean_series < q1 - 1.5 * iqr) | 
                        (clean_series > q3 + 1.5 * iqr)
                    ]
                    outlier_pct = (len(outliers) / len(clean_series)) * 100
                    if outlier_pct > 20:
                        col_issues.append(f"📊 {outlier_pct:.1f}% de valeurs aberrantes")
            
            if col_issues:
                issues.append({
                    'column': column,
                    'issues': col_issues,
                    'severity': 'high' if len(col_issues) > 2 else 'medium'
                })
        
        return {
            'total_issues': len(issues),
            'columns_with_issues': [issue['column'] for issue in issues],
            'detailed_issues': issues,
            'overall_quality': 'good' if len(issues) < len(df.columns) * 0.2 else 'needs_attention'
        }
        
    except Exception as e:
        print(f"Erreur lors de la détection des problèmes de qualité: {e}")
        return {
            'error': str(e),
            'total_issues': 0,
            'columns_with_issues': [],
            'detailed_issues': []
        }

def generate_variable_summary(df):
    """
    Generate comprehensive summary of all variables in the dataset
    
    Args:
        df: pandas DataFrame
        
    Returns:
        dict: Complete dataset summary
    """
    try:
        summary = {
            'dataset_info': {
                'n_rows': len(df),
                'n_columns': len(df.columns),
                'memory_usage': df.memory_usage(deep=True).sum(),
                'missing_cells': df.isnull().sum().sum(),
                'missing_percentage': (df.isnull().sum().sum() / (len(df) * len(df.columns))) * 100
            },
            'variables': {},
            'type_distribution': {'quantitative': 0, 'qualitative': 0},
            'quality_issues': detect_data_quality_issues(df)
        }
        
        # Analyze each variable
        for column in df.columns:
            var_analysis = analyze_variable_distribution(df[column])
            summary['variables'][column] = var_analysis
            summary['type_distribution'][var_analysis['type']] += 1
        
        return summary
        
    except Exception as e:
        print(f"Erreur lors de la génération du résumé: {e}")
        return {
            'error': str(e),
            'dataset_info': {},
            'variables': {},
            'type_distribution': {'quantitative': 0, 'qualitative': 0},
            'quality_issues': {}
        }
    


"""
Bivariate statistics utilities for DATA Management App
"""

def validate_bivariate_variables(df, x_var, y_var):
    """
    Validate variables for bivariate analysis        
    Returns:
        dict: Validation result with 'valid' and 'message'
    """
    try:
        # Check if variables exist
        if x_var not in df.columns:
            return {'valid': False, 'message': f"Variable '{x_var}' non trouvée"}
        if y_var not in df.columns:
            return {'valid': False, 'message': f"Variable '{y_var}' non trouvée"}
        # Check if data exists
        if df.empty:
            return {'valid': False, 'message': "DataFrame vide"}
        
        # Check for sufficient non-null pairs
        valid_pairs = df[[x_var, y_var]].dropna()
        if len(valid_pairs) < 3:
            return {'valid': False, 'message': f"Pas assez de paires valides (seulement {len(valid_pairs)})"}
        # Check for variance (avoid constant variables)
        if pd.api.types.is_numeric_dtype(df[x_var]) and df[x_var].nunique() == 1:
            return {'valid': False, 'message': f"Variable '{x_var}' est constante"}
        if pd.api.types.is_numeric_dtype(df[y_var]) and df[y_var].nunique() == 1:
            return {'valid': False, 'message': f"Variable '{y_var}' est constante"}
        return {'valid': True, 'message': 'Variables valides'}
        
    except Exception as e:
        return {'valid': False, 'message': f"Erreur de validation: {str(e)}"}

def determine_analysis_type(df, x_var, y_var):
    """
    Determine the type of bivariate analysis based on variable types       
    Returns:
        str: Analysis type ('quant_quant', 'quant_qual', 'qual_qual')
    """
    try:
        x_numeric = pd.api.types.is_numeric_dtype(df[x_var])
        y_numeric = pd.api.types.is_numeric_dtype(df[y_var])
        
        # Consider variables with many unique values as quantitative
        x_unique_ratio = df[x_var].nunique() / len(df) if len(df) > 0 else 0
        y_unique_ratio = df[y_var].nunique() / len(df) if len(df) > 0 else 0
        
        # Adjust classification based on unique values
        if x_numeric and x_unique_ratio < 0.1 and df[x_var].nunique() < 20:
            x_numeric = False
        if y_numeric and y_unique_ratio < 0.1 and df[y_var].nunique() < 20:
            y_numeric = False
        
        if x_numeric and y_numeric:
            return 'quant_quant'
        elif (x_numeric and not y_numeric) or (not x_numeric and y_numeric):
            return 'quant_qual'
        else:
            return 'qual_qual'
            
    except Exception:
        return 'quant_quant'  # Default

def get_bivariate_analysis(df, x_var, y_var, analysis_type='auto', 
                          viz_options=None, stats_options=None):
    """
    Perform comprehensive bivariate analysis
    
    Args:
        df: pandas DataFrame
        x_var: Name of X variable
        y_var: Name of Y variable
        analysis_type: Type of analysis ('auto', 'quant_quant', 'quant_qual', 'qual_qual')
        viz_options: List of visualization options
        stats_options: List of statistical test options
        
    Returns:
        dict: Complete analysis results
    """
    try:
        # Validate inputs
        validation = validate_bivariate_variables(df, x_var, y_var)
        if not validation['valid']:
            return {'error': validation['message']}
        
        # Determine analysis type
        if analysis_type == 'auto':
            analysis_type = determine_analysis_type(df, x_var, y_var)
        
        # Get clean data (pairs without missing values)
        clean_data = df[[x_var, y_var]].dropna()
        
        results = {
            'x_variable': x_var,
            'y_variable': y_var,
            'analysis_type': analysis_type,
            'n_obs': len(df),
            'complete_cases': len(clean_data),
            'missing_x': df[x_var].isnull().sum(),
            'missing_y': df[y_var].isnull().sum(),
            'viz_options': viz_options or [],
            'stats_options': stats_options or []
        }
        
        # Perform specific analysis based on type
        if analysis_type == 'quant_quant':
            results.update(analyze_quantitative_bivariate(clean_data, x_var, y_var, stats_options))
        elif analysis_type == 'quant_qual':
            results.update(analyze_mixed_bivariate(clean_data, x_var, y_var, stats_options))
        elif analysis_type == 'qual_qual':
            results.update(analyze_qualitative_bivariate(clean_data, x_var, y_var, stats_options))
        
        return results
        
    except Exception as e:
        return {'error': f"Erreur lors de l'analyse: {str(e)}"}

def analyze_quantitative_bivariate(df, x_var, y_var, stats_options=None):
    """
    Analyze two quantitative variables
    
    Args:
        df: Clean DataFrame (no missing values)
        x_var: Name of X variable
        y_var: Name of Y variable
        stats_options: List of statistical options
        
    Returns:
        dict: Analysis results
    """
    stats_options = stats_options or ['correlation']
    results = {'statistics': {}}
    
    try:
        x_data = df[x_var].values
        y_data = df[y_var].values
        
        # Basic descriptive statistics
        results['statistics'].update({
            'x_mean': float(np.mean(x_data)),
            'y_mean': float(np.mean(y_data)),
            'x_std': float(np.std(x_data, ddof=1)),
            'y_std': float(np.std(y_data, ddof=1)),
            'x_min': float(np.min(x_data)),
            'x_max': float(np.max(x_data)),
            'y_min': float(np.min(y_data)),
            'y_max': float(np.max(y_data))
        })
        
        # Correlation analysis
        if 'correlation' in stats_options:
            # Pearson correlation
            pearson_r, pearson_p = stats.pearsonr(x_data, y_data)
            results['statistics'].update({
                'pearson_r': float(pearson_r),
                'pearson_p': float(pearson_p)
            })
            
            # Spearman correlation
            spearman_r, spearman_p = stats.spearmanr(x_data, y_data)
            results['statistics'].update({
                'spearman_r': float(spearman_r),
                'spearman_p': float(spearman_p)
            })
            
            # Kendall correlation
            kendall_tau, kendall_p = stats.kendalltau(x_data, y_data)
            results['statistics'].update({
                'kendall_tau': float(kendall_tau),
                'kendall_p': float(kendall_p)
            })
        
        # Linear regression analysis
        if 'regression' in stats_options:
            # Simple linear regression
            slope, intercept, r_value, p_value, std_err = stats.linregress(x_data, y_data)
            
            results['statistics'].update({
                'slope': float(slope),
                'intercept': float(intercept),
                'r_squared': float(r_value**2),
                'slope_p': float(p_value),
                'slope_std_err': float(std_err)
            })
            
            # Regression predictions and residuals
            y_pred = slope * x_data + intercept
            residuals = y_data - y_pred
            
            results['statistics'].update({
                'residuals_mean': float(np.mean(residuals)),
                'residuals_std': float(np.std(residuals, ddof=1)),
                'residuals_min': float(np.min(residuals)),
                'residuals_max': float(np.max(residuals))
            })
        
        # Normality tests
        if 'normality' in stats_options:
            # Shapiro-Wilk test for X
            if len(x_data) <= 5000:  # Shapiro-Wilk has sample size limitations
                shapiro_x_stat, shapiro_x_p = stats.shapiro(x_data)
                results['statistics'].update({
                    'shapiro_x_stat': float(shapiro_x_stat),
                    'shapiro_x_p': float(shapiro_x_p)
                })
            
            # Shapiro-Wilk test for Y
            if len(y_data) <= 5000:
                shapiro_y_stat, shapiro_y_p = stats.shapiro(y_data)
                results['statistics'].update({
                    'shapiro_y_stat': float(shapiro_y_stat),
                    'shapiro_y_p': float(shapiro_y_p)
                })
            
            # Jarque-Bera test (alternative for larger samples)
            jb_x_stat, jb_x_p = stats.jarque_bera(x_data)
            jb_y_stat, jb_y_p = stats.jarque_bera(y_data)
            
            results['statistics'].update({
                'jarque_bera_x_stat': float(jb_x_stat),
                'jarque_bera_x_p': float(jb_x_p),
                'jarque_bera_y_stat': float(jb_y_stat),
                'jarque_bera_y_p': float(jb_y_p)
            })
        
        return results
        
    except Exception as e:
        return {'error': f"Erreur analyse quantitative: {str(e)}"}

def analyze_mixed_bivariate(df, x_var, y_var, stats_options=None):
    """
    Analyze one quantitative and one qualitative variable
    
    Args:
        df: Clean DataFrame (no missing values)
        x_var: Name of X variable
        y_var: Name of Y variable
        stats_options: List of statistical options
        
    Returns:
        dict: Analysis results
    """
    stats_options = stats_options or ['anova']
    results = {'statistics': {}}
    
    try:
        # Determine which variable is quantitative
        x_numeric = pd.api.types.is_numeric_dtype(df[x_var])
        y_numeric = pd.api.types.is_numeric_dtype(df[y_var])
        
        if x_numeric and not y_numeric:
            quant_var, qual_var = x_var, y_var
            quant_data = df[x_var]
            qual_data = df[y_var]
        else:
            quant_var, qual_var = y_var, x_var
            quant_data = df[y_var]
            qual_data = df[x_var]
        
        # Group statistics
        group_stats = {}
        groups = qual_data.unique()
        group_data = []
        
        for group in groups:
            group_values = quant_data[qual_data == group]
            if len(group_values) > 0:
                group_stats[group] = {
                    'count': len(group_values),
                    'mean': float(np.mean(group_values)),
                    'std': float(np.std(group_values, ddof=1)) if len(group_values) > 1 else 0.0,
                    'min': float(np.min(group_values)),
                    'max': float(np.max(group_values)),
                    'q1': float(np.percentile(group_values, 25)),
                    'median': float(np.median(group_values)),
                    'q3': float(np.percentile(group_values, 75))
                }
                group_data.append(group_values.values)
        
        results['statistics']['group_stats'] = group_stats
        results['statistics'].update({
            'quant_variable': quant_var,
            'qual_variable': qual_var,
            'n_groups': len(groups)
        })
        
        # ANOVA analysis
        if 'anova' in stats_options and len(group_data) >= 2:
            try:
                # One-way ANOVA
                f_statistic, f_p_value = stats.f_oneway(*group_data)
                
                # Calculate effect sizes
                # Eta-squared
                ss_between = sum([len(group) * (np.mean(group) - np.mean(quant_data))**2 
                                for group in group_data])
                ss_total = np.sum((quant_data - np.mean(quant_data))**2)
                eta_squared = ss_between / ss_total if ss_total > 0 else 0
                
                # Omega-squared (less biased than eta-squared)
                k = len(group_data)  # number of groups
                n = len(quant_data)  # total sample size
                omega_squared = max(0, (ss_between - (k - 1) * (ss_total - ss_between) / (n - k)) / 
                                  (ss_total + (ss_total - ss_between) / (n - k)))
                
                results['statistics'].update({
                    'f_statistic': float(f_statistic),
                    'f_p_value': float(f_p_value),
                    'eta_squared': float(eta_squared),
                    'omega_squared': float(omega_squared)
                })
                
            except Exception as e:
                print(f"Erreur ANOVA: {e}")
        
        # Tests of assumptions
        if 'variance_equality' in stats_options and len(group_data) >= 2:
            # Levene's test for equality of variances
            levene_stat, levene_p = stats.levene(*group_data)
            results['statistics'].update({
                'levene_stat': float(levene_stat),
                'levene_p': float(levene_p)
            })
            
            # Bartlett's test (assumes normality)
            try:
                bartlett_stat, bartlett_p = stats.bartlett(*group_data)
                results['statistics'].update({
                    'bartlett_stat': float(bartlett_stat),
                    'bartlett_p': float(bartlett_p)
                })
            except Exception:
                pass  # Bartlett test can fail with certain data
        
        # Normality tests
        if 'normality' in stats_options:
            for i, (group_name, group_values) in enumerate(zip(groups, group_data)):
                if len(group_values) >= 3:
                    try:
                        if len(group_values) <= 5000:
                            shapiro_stat, shapiro_p = stats.shapiro(group_values)
                            results['statistics'][f'shapiro_{group_name}_stat'] = float(shapiro_stat)
                            results['statistics'][f'shapiro_{group_name}_p'] = float(shapiro_p)
                    except Exception:
                        pass
        
        return results
        
    except Exception as e:
        return {'error': f"Erreur analyse mixte: {str(e)}"}

def analyze_qualitative_bivariate(df, x_var, y_var, stats_options=None):
    """
    Analyze two qualitative variables
    
    Args:
        df: Clean DataFrame (no missing values)
        x_var: Name of X variable
        y_var: Name of Y variable
        stats_options: List of statistical options
        
    Returns:
        dict: Analysis results
    """
    stats_options = stats_options or ['independence']
    results = {'statistics': {}}
    
    try:
        # Create contingency table
        contingency_table = pd.crosstab(df[x_var], df[y_var])
        
        # Basic table information
        results['statistics'].update({
            'n_rows': contingency_table.shape[0],
            'n_cols': contingency_table.shape[1],
            'total_observations': int(contingency_table.sum().sum())
        })
        
        # Store contingency table
        results['contingency_table'] = contingency_table.to_dict()
        
        # Count cells with frequency < 5 (important for Chi-square validity)
        low_freq_cells = (contingency_table < 5).sum().sum()
        results['statistics']['low_freq_cells'] = int(low_freq_cells)
        
        # Independence tests
        if 'independence' in stats_options:
            # Chi-square test of independence
            try:
                chi2_stat, chi2_p, dof, expected = chi2_contingency(contingency_table)
                
                # Critical value at alpha = 0.05
                chi2_critical = stats.chi2.ppf(0.95, dof)
                
                results['statistics'].update({
                    'chi2_stat': float(chi2_stat),
                    'chi2_p': float(chi2_p),
                    'chi2_df': int(dof),
                    'chi2_critical': float(chi2_critical)
                })
                
                # Store expected frequencies
                results['expected_frequencies'] = pd.DataFrame(expected, 
                                                             index=contingency_table.index,
                                                             columns=contingency_table.columns).to_dict()
                
            except Exception as e:
                print(f"Erreur Chi-square: {e}")
        
        # Association measures
        if 'association' in stats_options:
            try:
                # Cramer's V
                n = contingency_table.sum().sum()
                chi2_stat = results['statistics'].get('chi2_stat', 0)
                # V = sqrt(chi2 / (n * (k - 1))) with k = min(rows, cols)
                k_min = min(contingency_table.shape)
                cramers_v = (
                    float(np.sqrt(chi2_stat / (n * (k_min - 1))))
                    if k_min > 1 and n > 0 else 0.0
                )
                
                # Contingency coefficient
                contingency_coeff = np.sqrt(chi2_stat / (chi2_stat + n))
                
                results['statistics'].update({
                    'cramers_v': float(cramers_v),
                    'contingency_coeff': float(contingency_coeff)
                })
                
                # Lambda coefficient (Goodman and Kruskal's lambda)
                # Asymmetric lambda (Y given X)
                max_row_totals = contingency_table.sum(axis=1).max()
                max_col_in_rows = contingency_table.max(axis=1).sum()
                total = contingency_table.sum().sum()
                max_col_total = contingency_table.sum(axis=0).max()
                
                lambda_y_given_x = (max_col_in_rows - max_col_total) / (total - max_col_total) if total != max_col_total else 0
                
                results['statistics']['lambda_y_given_x'] = float(lambda_y_given_x)
                
            except Exception as e:
                print(f"Erreur mesures d'association: {e}")
        
        # Fisher's exact test (for 2x2 tables)
        if 'fisher' in stats_options and contingency_table.shape == (2, 2):
            try:
                odds_ratio, fisher_p = fisher_exact(contingency_table.values)
                results['statistics'].update({
                    'fisher_exact_p': float(fisher_p),
                    'odds_ratio': float(odds_ratio)
                })
            except Exception as e:
                print(f"Erreur Fisher exact: {e}")
        
        # Symmetry tests
        if 'symmetry' in stats_options and contingency_table.shape[0] == contingency_table.shape[1]:
            # McNemar's test for paired data (if applicable)
            try:
                # This is a simplified version - full McNemar requires paired data
                results['statistics']['symmetry_note'] = "Test de symétrie disponible pour données appariées"
            except Exception:
                pass
        
        return results
        
    except Exception as e:
        return {'error': f"Erreur analyse qualitative: {str(e)}"}

def calculate_effect_sizes(analysis_type, statistics):
    """
    Calculate and interpret effect sizes
    
    Args:
        analysis_type: Type of analysis
        statistics: Dictionary of statistical results
        
    Returns:
        dict: Effect sizes and interpretations
    """
    effect_sizes = {}
    
    try:
        if analysis_type == 'quant_quant':
            # Correlation effect sizes
            if 'pearson_r' in statistics:
                r = abs(statistics['pearson_r'])
                if r < 0.1:
                    effect_sizes['correlation_interpretation'] = "Négligeable"
                elif r < 0.3:
                    effect_sizes['correlation_interpretation'] = "Faible"
                elif r < 0.5:
                    effect_sizes['correlation_interpretation'] = "Modérée"
                else:
                    effect_sizes['correlation_interpretation'] = "Forte"
            
            # R-squared interpretation
            if 'r_squared' in statistics:
                r2 = statistics['r_squared']
                effect_sizes['variance_explained'] = f"{r2*100:.1f}%"
                if r2 < 0.01:
                    effect_sizes['r_squared_interpretation'] = "Négligeable"
                elif r2 < 0.09:
                    effect_sizes['r_squared_interpretation'] = "Petit effet"
                elif r2 < 0.25:
                    effect_sizes['r_squared_interpretation'] = "Effet modéré"
                else:
                    effect_sizes['r_squared_interpretation'] = "Grand effet"
        
        elif analysis_type == 'quant_qual':
            # Eta-squared interpretation (ANOVA)
            if 'eta_squared' in statistics:
                eta2 = statistics['eta_squared']
                if eta2 < 0.01:
                    effect_sizes['eta_squared_interpretation'] = "Négligeable"
                elif eta2 < 0.06:
                    effect_sizes['eta_squared_interpretation'] = "Petit effet"
                elif eta2 < 0.14:
                    effect_sizes['eta_squared_interpretation'] = "Effet modéré"
                else:
                    effect_sizes['eta_squared_interpretation'] = "Grand effet"
        
        elif analysis_type == 'qual_qual':
            # Cramer's V interpretation
            if 'cramers_v' in statistics:
                v = statistics['cramers_v']
                if v < 0.1:
                    effect_sizes['cramers_v_interpretation'] = "Association négligeable"
                elif v < 0.3:
                    effect_sizes['cramers_v_interpretation'] = "Association faible"
                elif v < 0.5:
                    effect_sizes['cramers_v_interpretation'] = "Association modérée"
                else:
                    effect_sizes['cramers_v_interpretation'] = "Association forte"
        
        return effect_sizes
        
    except Exception as e:
        return {'error': f"Erreur calcul tailles d'effet: {str(e)}"}

def generate_bivariate_interpretation(analysis_results):
    """
    Generate text interpretation of bivariate analysis results
    
    Args:
        analysis_results: Complete analysis results dictionary
        
    Returns:
        dict: Interpretation texts
    """
    interpretation = {
        'summary': '',
        'statistical_significance': '',
        'effect_size': '',
        'recommendations': []
    }
    
    try:
        analysis_type = analysis_results.get('analysis_type', 'unknown')
        statistics = analysis_results.get('statistics', {})
        x_var = analysis_results.get('x_variable', 'X')
        y_var = analysis_results.get('y_variable', 'Y')
        
        # Generate summary based on analysis type
        if analysis_type == 'quant_quant':
            pearson_r = statistics.get('pearson_r', 0)
            pearson_p = statistics.get('pearson_p', 1)
            
            interpretation['summary'] = f"Analyse de corrélation entre {x_var} et {y_var}. "
            
            if pearson_p < 0.05:
                direction = "positive" if pearson_r > 0 else "négative"
                interpretation['summary'] += f"Corrélation {direction} significative (r = {pearson_r:.3f}, p = {pearson_p:.3f})."
                interpretation['statistical_significance'] = f"La corrélation est statistiquement significative (p < 0.05)."
            else:
                interpretation['summary'] += f"Pas de corrélation significative détectée (r = {pearson_r:.3f}, p = {pearson_p:.3f})."
                interpretation['statistical_significance'] = f"La corrélation n'est pas statistiquement significative (p ≥ 0.05)."
        
        elif analysis_type == 'quant_qual':
            f_stat = statistics.get('f_statistic', 0)
            f_p = statistics.get('f_p_value', 1)
            
            interpretation['summary'] = f"Analyse de variance de {statistics.get('quant_variable', 'variable quantitative')} selon {statistics.get('qual_variable', 'variable qualitative')}. "
            
            if f_p < 0.05:
                interpretation['summary'] += f"Différences significatives entre groupes (F = {f_stat:.3f}, p = {f_p:.3f})."
                interpretation['statistical_significance'] = "Les différences entre groupes sont statistiquement significatives."
            else:
                interpretation['summary'] += f"Pas de différences significatives entre groupes (F = {f_stat:.3f}, p = {f_p:.3f})."
                interpretation['statistical_significance'] = "Les différences entre groupes ne sont pas statistiquement significatives."
        
        elif analysis_type == 'qual_qual':
            chi2_stat = statistics.get('chi2_stat', 0)
            chi2_p = statistics.get('chi2_p', 1)
            
            interpretation['summary'] = f"Test d'indépendance entre {x_var} et {y_var}. "
            
            if chi2_p < 0.05:
                interpretation['summary'] += f"Les variables sont dépendantes (χ² = {chi2_stat:.3f}, p = {chi2_p:.3f})."
                interpretation['statistical_significance'] = "Les variables ne sont pas indépendantes (association significative)."
            else:
                interpretation['summary'] += f"Les variables semblent indépendantes (χ² = {chi2_stat:.3f}, p = {chi2_p:.3f})."
                interpretation['statistical_significance'] = "Aucune association significative détectée entre les variables."
        
        # Add effect size interpretation
        effect_sizes = calculate_effect_sizes(analysis_type, statistics)
        if effect_sizes:
            interpretation['effect_size'] = "; ".join([f"{k}: {v}" for k, v in effect_sizes.items() if not k.endswith('_interpretation')])
        
        # Generate recommendations
        interpretation['recommendations'] = generate_recommendations(analysis_results)
        
        return interpretation
        
    except Exception as e:
        return {'error': f"Erreur génération interprétation: {str(e)}"}

def generate_recommendations(analysis_results):
    """
    Generate analysis recommendations based on results
    
    Args:
        analysis_results: Complete analysis results dictionary
        
    Returns:
        list: List of recommendation strings
    """
    recommendations = []
    
    try:
        analysis_type = analysis_results.get('analysis_type')
        statistics = analysis_results.get('statistics', {})
        complete_cases = analysis_results.get('complete_cases', 0)
        total_cases = analysis_results.get('n_obs', 0)
        
        # General recommendations
        missing_rate = (total_cases - complete_cases) / total_cases if total_cases > 0 else 0
        if missing_rate > 0.1:
            recommendations.append(f"Attention: {missing_rate*100:.1f}% de données manquantes. Considérez l'imputation.")
        
        # Specific recommendations by analysis type
        if analysis_type == 'quant_quant':
            # Check sample size for correlation
            if complete_cases < 30:
                recommendations.append("Échantillon petit (n < 30). Interprétez les corrélations avec prudence.")
            
            # Check for normality
            shapiro_x_p = statistics.get('shapiro_x_p', 1)
            shapiro_y_p = statistics.get('shapiro_y_p', 1)
            
            if shapiro_x_p < 0.05 or shapiro_y_p < 0.05:
                recommendations.append("Variables non-normales détectées. Considérez la corrélation de Spearman.")
            
            # Check R-squared
            r_squared = statistics.get('r_squared', 0)
            if r_squared < 0.1:
                recommendations.append("Faible variance expliquée. Explorez d'autres variables ou relations non-linéaires.")
        
        elif analysis_type == 'quant_qual':
            # Check group sizes
            group_stats = statistics.get('group_stats', {})
            min_group_size = min([stats['count'] for stats in group_stats.values()]) if group_stats else 0
            
            if min_group_size < 5:
                recommendations.append("Certains groupes ont moins de 5 observations. Résultats à interpréter avec prudence.")
            
            # Check variance equality
            levene_p = statistics.get('levene_p', 1)
            if levene_p < 0.05:
                recommendations.append("Variances inégales détectées. Considérez le test de Welch ou une transformation.")
        
        elif analysis_type == 'qual_qual':
            # Check expected frequencies
            low_freq_cells = statistics.get('low_freq_cells', 0)
            total_cells = statistics.get('n_rows', 1) * statistics.get('n_cols', 1)
            
            if low_freq_cells > total_cells * 0.2:
                recommendations.append("Plus de 20% des cellules ont des effectifs < 5. Considérez le test exact de Fisher ou regroupez les modalités.")
            
            # Check table size
            if statistics.get('n_rows', 0) == 2 and statistics.get('n_cols', 0) == 2:
                recommendations.append("Tableau 2×2 détecté. Le test exact de Fisher est disponible.")
        
        return recommendations
        
    except Exception as e:
        return [f"Erreur génération recommandations: {str(e)}"]
    


# ==================================================================
# Analyse multivariée — ACP (Composantes Principales)
# ==================================================================

def validate_pca_variables(df, columns):
    """Valide la sélection de variables pour une ACP. Returns: {'valid','message'}"""
    try:
        missing = [c for c in columns if c not in df.columns]
        if missing:
            return {'valid': False, 'message': f"Variable(s) introuvable(s) : {', '.join(missing)}"}
        if len(columns) < 2:
            return {'valid': False, 'message': "Sélectionnez au moins 2 variables quantitatives"}
        non_numeric = [c for c in columns if not pd.api.types.is_numeric_dtype(df[c])]
        if non_numeric:
            return {'valid': False, 'message': f"Variable(s) non quantitative(s) : {', '.join(non_numeric)}"}
        clean = df[columns].dropna()
        if len(clean) < len(columns) + 1:
            return {'valid': False, 'message': "Pas assez d'observations complètes (voir Traitement > Valeurs manquantes)"}
        constant = [c for c in columns if df[c].dropna().nunique() <= 1]
        if constant:
            return {'valid': False, 'message': f"Variable(s) constante(s), sans variance : {', '.join(constant)}"}
        return {'valid': True, 'message': 'Variables valides'}
    except Exception as e:
        return {'valid': False, 'message': f"Erreur de validation : {str(e)}"}


def _pca_adequacy_verdict(kmo_total):
    if kmo_total >= 0.8:
        return 'bonne'
    if kmo_total >= 0.6:
        return 'moyenne'
    return 'faible'


def get_pca_adequacy(df, columns):
    """Pré-test d'adéquation ACP : KMO (global + par variable) + Bartlett. Jamais bloquant."""
    try:
        validation = validate_pca_variables(df, columns)
        if not validation['valid']:
            return {'error': validation['message']}

        clean = df[columns].dropna()
        kmo_per_var, kmo_total = calculate_kmo(clean)
        chi2, p_value = calculate_bartlett_sphericity(clean)
        p = len(columns)
        dof = p * (p - 1) / 2

        kmo_by_variable = {col: float(kmo_per_var[i]) for i, col in enumerate(columns)}
        low_kmo = [col for col, v in kmo_by_variable.items() if v < 0.5]

        return {
            'n_obs': int(len(clean)),
            'n_variables': p,
            'kmo_total': float(kmo_total),
            'kmo_by_variable': kmo_by_variable,
            'kmo_low_variables': low_kmo,
            'bartlett_chi2': float(chi2),
            'bartlett_dof': dof,
            'bartlett_p': float(p_value),
            'verdict': _pca_adequacy_verdict(kmo_total),
        }
    except Exception as e:
        return {'error': f"Erreur lors du calcul d'adéquation : {str(e)}"}


def get_pca_analysis(df, columns, n_components='auto', scale='reduced'):
    """
    ACP complète (via `prince`).
    scale: 'reduced' (centrée-réduite, recommandé si unités différentes) ou 'raw'.
    n_components: entier, ou 'auto' (critère de Kaiser : valeurs propres > 1).
    """
    import prince
    try:
        validation = validate_pca_variables(df, columns)
        if not validation['valid']:
            return {'error': validation['message']}
        if scale not in ('reduced', 'raw'):
            return {'error': "Le paramètre d'échelle doit être 'reduced' ou 'raw'"}

        clean = df[columns].dropna().reset_index(drop=True)
        max_k = min(len(columns), len(clean) - 1)
        if max_k < 2:
            return {'error': "Pas assez d'observations ou de variables pour une ACP"}

        rescale_std = (scale == 'reduced')
        full_pca = prince.PCA(
            n_components=max_k, rescale_with_mean=True, rescale_with_std=rescale_std,
            engine='sklearn', random_state=42,
        ).fit(clean)

        if n_components == 'auto':
            eig = full_pca.eigenvalues_
            k = max(2, min(int((eig > 1).sum()), max_k))
        else:
            k = max(2, min(int(n_components), max_k))

        pca = full_pca if k == max_k else prince.PCA(
            n_components=k, rescale_with_mean=True, rescale_with_std=rescale_std,
            engine='sklearn', random_state=42,
        ).fit(clean)

        axes = [f"F{i+1}" for i in range(k)]

        loadings_df = pca.column_correlations.iloc[:, :k].copy()
        loadings_df.columns = axes
        var_cos2_df = pca.column_cosine_similarities_.iloc[:, :k].copy()
        var_cos2_df.columns = axes
        var_contrib_df = (pca.column_contributions_.iloc[:, :k] * 100).copy()
        var_contrib_df.columns = axes

        row_coords_df = pca.row_coordinates(clean).iloc[:, :k].copy()
        row_coords_df.columns = axes
        row_cos2_df = pca.row_cosine_similarities(clean).iloc[:, :k].copy()
        row_cos2_df.columns = axes
        row_contrib_df = (pca.row_contributions_.iloc[:, :k] * 100).copy()
        row_contrib_df.columns = axes

        return {
            'columns': list(columns),
            'scale': scale,
            'n_obs': int(len(clean)),
            'n_components': k,
            'axes': axes,
            'eigenvalues': pca.eigenvalues_[:k].tolist(),
            'variance_pct': pca.percentage_of_variance_[:k].tolist(),
            'cumulative_variance_pct': pca.cumulative_percentage_of_variance_[:k].tolist(),
            'loadings': loadings_df.reset_index().to_dict(orient='records'),
            'variable_cos2': var_cos2_df.reset_index().to_dict(orient='records'),
            'variable_contributions': var_contrib_df.reset_index().to_dict(orient='records'),
            'individuals': row_coords_df.reset_index().rename(columns={'index': 'id'}).to_dict(orient='records'),
            'individuals_cos2': row_cos2_df.reset_index().rename(columns={'index': 'id'}).to_dict(orient='records'),
            'individuals_contributions': row_contrib_df.reset_index().rename(columns={'index': 'id'}).to_dict(orient='records'),
        }
    except Exception as e:
        return {'error': f"Erreur lors de l'ACP : {str(e)}"}
    
# ==================================================================
# Analyse multivariée — AFC (Correspondances, 2 variables catégorielles)
# ==================================================================

def validate_ca_variables(df, x, y):
    """Valide un couple de variables pour une AFC. Returns: {'valid','message'}"""
    try:
        if x not in df.columns:
            return {'valid': False, 'message': f"Variable '{x}' introuvable"}
        if y not in df.columns:
            return {'valid': False, 'message': f"Variable '{y}' introuvable"}
        if x == y:
            return {'valid': False, 'message': "Sélectionnez deux variables différentes"}
        if detect_variable_type(df[x]) != 'qualitative':
            return {'valid': False, 'message': f"'{x}' n'est pas une variable catégorielle"}
        if detect_variable_type(df[y]) != 'qualitative':
            return {'valid': False, 'message': f"'{y}' n'est pas une variable catégorielle"}
        clean = df[[x, y]].dropna()
        if len(clean) < 5:
            return {'valid': False, 'message': "Pas assez d'observations complètes"}
        ct = pd.crosstab(clean[x], clean[y])
        if ct.shape[0] < 2 or ct.shape[1] < 2:
            return {'valid': False, 'message': "Tableau de contingence dégénéré (une seule ligne ou colonne après nettoyage)"}
        rares = ct.index[ct.sum(axis=1) == 1].tolist() + ct.columns[ct.sum(axis=0) == 1].tolist()
        if rares:
            return {'valid': False, 'message': f"Modalité(s) n'apparaissant qu'une fois : {', '.join(map(str, rares))}"}
        return {'valid': True, 'message': 'Variables valides'}
    except Exception as e:
        return {'valid': False, 'message': f"Erreur de validation : {str(e)}"}


def get_ca_adequacy(df, x, y):
    """Pré-test AFC : test du χ² d'indépendance sur le tableau de contingence."""
    try:
        validation = validate_ca_variables(df, x, y)
        if not validation['valid']:
            return {'error': validation['message']}
        clean = df[[x, y]].dropna()
        ct = pd.crosstab(clean[x], clean[y])
        chi2, p_value, dof, expected = chi2_contingency(ct)
        low_freq_cells = int((expected < 5).sum())
        total_cells = int(expected.size)
        low_freq_pct = round(100 * low_freq_cells / total_cells, 1)
        return {
            'n_obs': int(len(clean)), 'n_rows': int(ct.shape[0]), 'n_cols': int(ct.shape[1]),
            'chi2': float(chi2), 'dof': int(dof), 'p_value': float(p_value),
            'low_freq_cells': low_freq_cells, 'total_cells': total_cells, 'low_freq_pct': low_freq_pct,
            'alert_low_freq': low_freq_pct > 20,
        }
    except Exception as e:
        return {'error': f"Erreur lors du calcul d'adéquation : {str(e)}"}


def get_ca_analysis(df, x, y):
    """AFC complète (via `prince`) : inertie par axe, coordonnées/contributions/cos² lignes et colonnes."""
    import prince
    try:
        validation = validate_ca_variables(df, x, y)
        if not validation['valid']:
            return {'error': validation['message']}
        clean = df[[x, y]].dropna()
        ct = pd.crosstab(clean[x], clean[y])
        k = max(1, min(ct.shape[0] - 1, ct.shape[1] - 1, 10))
        ca = prince.CA(n_components=k, engine='sklearn', random_state=42).fit(ct)
        axes = [f"F{i+1}" for i in range(k)]

        def _fmt(dframe):
            d = dframe.iloc[:, :k].copy()
            d.columns = axes
            d = d.reset_index()
            return d.rename(columns={d.columns[0]: 'category'}).to_dict(orient='records')

        return {
            'x': x, 'y': y,
            'n_obs': int(len(clean)), 'n_rows': int(ct.shape[0]), 'n_cols': int(ct.shape[1]),
            'total_inertia': float(ca.total_inertia_), 'n_components': k, 'axes': axes,
            'eigenvalues': ca.eigenvalues_[:k].tolist(),
            'variance_pct': ca.percentage_of_variance_[:k].tolist(),
            'cumulative_variance_pct': np.cumsum(ca.percentage_of_variance_[:k]).tolist(),
            'row_coordinates': _fmt(ca.row_coordinates(ct)),
            'row_contributions': _fmt(ca.row_contributions_ * 100),
            'row_cos2': _fmt(ca.row_cosine_similarities(ct)),
            'col_coordinates': _fmt(ca.column_coordinates(ct)),
            'col_contributions': _fmt(ca.column_contributions_ * 100),
            'col_cos2': _fmt(ca.column_cosine_similarities(ct)),
            'contingency_table': ct.reset_index().to_dict(orient='records'),
        }
    except Exception as e:
        return {'error': f"Erreur lors de l'AFC : {str(e)}"}
    

# ==================================================================
# Analyse multivariée — ACM (Correspondances Multiples, ≥2 var. catégorielles)
# ==================================================================

def validate_mca_variables(df, columns):
    """Valide la sélection de variables pour une ACM. Returns: {'valid','message'}"""
    try:
        missing = [c for c in columns if c not in df.columns]
        if missing:
            return {'valid': False, 'message': f"Variable(s) introuvable(s) : {', '.join(missing)}"}
        if len(columns) < 2:
            return {'valid': False, 'message': "Sélectionnez au moins 2 variables catégorielles"}
        non_qual = [c for c in columns if detect_variable_type(df[c]) != 'qualitative']
        if non_qual:
            return {'valid': False, 'message': f"Variable(s) non catégorielle(s) : {', '.join(non_qual)}"}
        clean = df[columns].dropna()
        if len(clean) < 5:
            return {'valid': False, 'message': "Pas assez d'observations complètes"}
        single_modality = [c for c in columns if clean[c].nunique() < 2]
        if single_modality:
            return {'valid': False, 'message': f"Variable(s) à une seule modalité après nettoyage : {', '.join(single_modality)}"}
        return {'valid': True, 'message': 'Variables valides'}
    except Exception as e:
        return {'valid': False, 'message': f"Erreur de validation : {str(e)}"}


def get_mca_adequacy(df, columns):
    """Pré-test ACM : nombre de modalités par variable, alerte modalité rare (<5) ou déséquilibre."""
    try:
        validation = validate_mca_variables(df, columns)
        if not validation['valid']:
            return {'error': validation['message']}
        clean = df[columns].dropna()
        variables, n_modalities_list, alert_rare = [], [], False
        for c in columns:
            counts = clean[c].value_counts()
            n_mod = int(counts.shape[0])
            n_modalities_list.append(n_mod)
            rare = counts[counts < 5].index.tolist()
            if rare:
                alert_rare = True
            variables.append({
                'name': c, 'n_modalities': n_mod,
                'min_modality_count': int(counts.min()),
                'rare_modalities': [str(m) for m in rare],
            })
        median_mod = float(np.median(n_modalities_list))
        alert_disproportionate = False
        for v in variables:
            v['disproportionate'] = median_mod > 0 and v['n_modalities'] > 3 * median_mod
            alert_disproportionate = alert_disproportionate or v['disproportionate']
        return {
            'n_obs': int(len(clean)), 'n_variables': len(columns), 'variables': variables,
            'alert_rare_modality': alert_rare, 'alert_disproportionate': alert_disproportionate,
        }
    except Exception as e:
        return {'error': f"Erreur lors du calcul d'adéquation : {str(e)}"}


def _cronbach_alpha(p, eigenvalue):
    """alpha_k = (p/(p-1)) × (1 - 1/λk) — λk = valeur propre BRUTE (non corrigée Benzécri)."""
    if eigenvalue is None or eigenvalue <= 0:
        return None
    return (p / (p - 1)) * (1 - 1 / eigenvalue)


def get_mca_analysis(df, columns, n_components='auto'):
    """ACM complète (via `prince`) : valeurs propres brutes + Benzécri, coordonnées/contributions/
    cos² individus et modalités, alpha de Cronbach par axe (formule Saporta)."""
    import prince
    try:
        validation = validate_mca_variables(df, columns)
        if not validation['valid']:
            return {'error': validation['message']}
        clean = df[columns].dropna().reset_index(drop=True)
        p = len(columns)
        total_modalities = sum(clean[c].nunique() for c in columns)
        max_k = max(1, min(10, len(clean) - 1, total_modalities - p))

        if n_components == 'auto':
            k = min(max_k, max(2, p))
        else:
            k = max(1, min(int(n_components), max_k))

        mca = prince.MCA(n_components=k, engine='sklearn', random_state=42).fit(clean)
        mca_bz = prince.MCA(n_components=k, engine='sklearn', random_state=42, correction='benzecri').fit(clean)

        axes = [f"F{i+1}" for i in range(k)]
        eigenvalues = mca.eigenvalues_[:k].tolist()
        alphas = [_cronbach_alpha(p, lam) for lam in eigenvalues]

        def _fmt(dframe, key_name, split_variable=False):
            d = dframe.iloc[:, :k].copy()
            d.columns = axes
            d = d.reset_index().rename(columns={dframe.reset_index().columns[0]: key_name})
            if split_variable:
                parts = d[key_name].astype(str).str.split('__', n=1, expand=True)
                d.insert(0, 'variable', parts[0])
                d[key_name] = parts[1]
            return d.to_dict(orient='records')

        return {
            'columns': list(columns), 'n_obs': int(len(clean)), 'n_components': k, 'axes': axes,
            'eigenvalues': eigenvalues,
            'eigenvalues_benzecri': mca_bz.eigenvalues_[:k].tolist(),
            'variance_pct': mca.percentage_of_variance_[:k].tolist(),
            'variance_pct_benzecri': mca_bz.percentage_of_variance_[:k].tolist(),
            'cumulative_variance_pct': np.cumsum(mca.percentage_of_variance_[:k]).tolist(),
            'cronbach_alpha': [{'axe': axes[i], 'alpha': alphas[i]} for i in range(k)],
            'individuals': _fmt(mca.row_coordinates(clean), 'id'),
            'individuals_cos2': _fmt(mca.row_cosine_similarities(clean), 'id'),
            'individuals_contributions': _fmt(mca.row_contributions_ * 100, 'id'),
            'modalities': _fmt(mca.column_coordinates(clean), 'modality', split_variable=True),
            'modalities_cos2': _fmt(mca.column_cosine_similarities(clean), 'modality', split_variable=True),
            'modalities_contributions': _fmt(mca.column_contributions_ * 100, 'modality', split_variable=True),
        }
    except Exception as e:
        return {'error': f"Erreur lors de l'ACM : {str(e)}"}
    

# ==================================================================
# Multivarié — enrichissements optionnels (coloration + regroupement)
# ==================================================================

def attach_individual_groups(result, df, color_by):
    """Ajoute à chaque individu la valeur d'une variable catégorielle 'color_by'
    (pour colorer le nuage). Aligné sur les mêmes lignes que l'analyse."""
    if not color_by:
        return result
    if color_by not in df.columns:
        return {'error': f"Variable de coloration '{color_by}' introuvable"}
    kept_index = df[result['columns']].dropna().index
    values = df.loc[kept_index, color_by].reset_index(drop=True)
    for i, ind in enumerate(result['individuals']):
        v = values.iloc[i] if i < len(values) else None
        ind['group'] = None if pd.isna(v) else str(v)
    result['color_by'] = color_by
    result['groups'] = sorted({ind['group'] for ind in result['individuals'] if ind['group'] is not None})
    return result


def cluster_records_by_coords(records, axes, n_clusters):
    """k-means sur les coordonnées factorielles. Ajoute 'cluster' (entier) à chaque enregistrement.
    Regroupe les MODALITÉS qui se ressemblent (usage descriptif, jamais un verdict)."""
    from sklearn.cluster import KMeans
    n = len(records)
    if n < 2:
        return records, {'error': "Pas assez de points à regrouper"}
    k = max(2, min(int(n_clusters), n))
    X = np.array([[float(r.get(a, 0.0)) for a in axes] for r in records])
    labels = KMeans(n_clusters=k, n_init=10, random_state=42).fit_predict(X)
    for i, r in enumerate(records):
        r['cluster'] = int(labels[i])
    return records, {'n_clusters': k}