"""
Data processing utilities for DATA Management App
"""

import pandas as pd
import numpy as np
import base64
import mapclassify
import uuid
import io
from sklearn.impute import KNNImputer
from sklearn.preprocessing import LabelEncoder
import warnings
warnings.filterwarnings('ignore')

def parse_uploaded_file(contents, filename):
    """
    Parse uploaded file contents
    
    Args:
        contents: Base64 encoded file contents
        filename: Name of the uploaded file
        
    Returns:
        tuple: (DataFrame, error_message)
    """
    try:
        content_type, content_string = contents.split(',')
        decoded = base64.b64decode(content_string)
        
        if filename.endswith('.csv'):
            # Try different encodings and separators
            encodings = ['utf-8', 'latin-1', 'cp1252', 'iso-8859-1']
            separators = [',', ';', '\t']
            
            for encoding in encodings:
                for sep in separators:
                    try:
                        df = pd.read_csv(io.StringIO(decoded.decode(encoding)), 
                                       separator=sep, 
                                       encoding=encoding)
                        if len(df.columns) > 1 and len(df) > 0:
                            return df, None
                    except:
                        continue
            
            # Fallback: try with default parameters
            try:
                df = pd.read_csv(io.StringIO(decoded.decode('utf-8')))
                return df, None
            except Exception as e:
                return None, f"Impossible de lire le fichier CSV: {str(e)}"
                
        elif filename.endswith(('.xlsx', '.xls')):
            try:
                df = pd.read_excel(io.BytesIO(decoded))
                return df, None
            except Exception as e:
                return None, f"Impossible de lire le fichier Excel: {str(e)}"
        else:
            return None, "Format de fichier non supporté. Utilisez CSV ou Excel."
            
    except Exception as e:
        return None, f"Erreur lors du parsing: {str(e)}"

def get_data_summary(df):
    """
    Get comprehensive data summary
    
    Args:
        df: pandas DataFrame
        
    Returns:
        dict: Data summary statistics
    """
    try:
        # Basic info
        n_rows, n_cols = df.shape
        n_duplicates = df.duplicated().sum()
        
        # Missing values analysis
        missing_counts = df.isnull().sum()
        missing_total = missing_counts.sum()
        missing_by_column = missing_counts[missing_counts > 0].to_dict()
        missing_percentage = (missing_counts / len(df) * 100).round(2)
        
        # Data types
        dtypes_dict = df.dtypes.astype(str).to_dict()
        
        # Memory usage
        memory_usage = df.memory_usage(deep=True).sum()
        
        # Numeric columns statistics
        numeric_cols = df.select_dtypes(include=[np.number]).columns.tolist()
        numeric_stats = {}
        if numeric_cols:
            numeric_stats = df[numeric_cols].describe().to_dict()
        
        # Categorical columns statistics
        categorical_cols = df.select_dtypes(include=['object', 'category']).columns.tolist()
        categorical_stats = {}
        for col in categorical_cols:
            unique_values = df[col].nunique()
            most_frequent = df[col].mode().iloc[0] if len(df[col].mode()) > 0 else None
            categorical_stats[col] = {
                'unique_count': unique_values,
                'most_frequent': most_frequent
            }
        
        return {
            'n_rows': n_rows,
            'n_cols': n_cols,
            'n_duplicates': n_duplicates,
            'missing_total': missing_total,
            'missing_by_column': missing_by_column,
            'missing_percentage': missing_percentage.to_dict(),
            'dtypes': dtypes_dict,
            'memory_usage': memory_usage,
            'numeric_columns': numeric_cols,
            'categorical_columns': categorical_cols,
            'numeric_stats': numeric_stats,
            'categorical_stats': categorical_stats
        }
        
    except Exception as e:
        return {'error': str(e)}

def classify_variable_types(df):
    """
    Classify variables into different types
    Args:
        df: pandas DataFrame
    Returns:
        dict: Variables classified by type
    """
    try:
        numeric_cols = []
        categorical_cols = []
        datetime_cols = []
        boolean_cols = []
        
        for col in df.columns:
            dtype = str(df[col].dtype)
            unique_ratio = df[col].nunique() / len(df)
            unique_count = df[col].nunique()
            
            # Datetime columns
            if 'datetime' in dtype or 'timedelta' in dtype:
                datetime_cols.append(col)
            # Boolean columns
            elif dtype == 'bool' or unique_count == 2:
                boolean_cols.append(col)
            # Numeric columns
            elif dtype in ['int64', 'float64', 'int32', 'float32']:
                # Check if it's actually categorical (few unique values)
                if unique_count < 10 and unique_ratio < 0.05:
                    categorical_cols.append(col)
                else:
                    numeric_cols.append(col)
            # Categorical columns
            else:
                categorical_cols.append(col)
        
        return {
            'numeric': numeric_cols,
            'categorical': categorical_cols,
            'datetime': datetime_cols,
            'boolean': boolean_cols
        }
        
    except Exception as e:
        return {'error': str(e)}

def get_categorical_analysis(df, column_name):
    """
    Get detailed analysis of a categorical variable
    
    Args:
        df: pandas DataFrame
        column_name: Name of the categorical column
        
    Returns:
        dict: Analysis results
    """
    try:
        if column_name not in df.columns:
            return None
        
        series = df[column_name]
        
        # Basic statistics
        unique_count = series.nunique()
        total_count = len(series)
        missing_count = series.isnull().sum()
        
        # Value counts
        value_counts = series.value_counts().to_dict()
        
        # Frequencies
        frequencies = (series.value_counts() / total_count * 100).to_dict()
        
        # Top categories
        top_categories = series.value_counts().head(10).to_dict()
        
        return {
            'unique_count': unique_count,
            'total_count': total_count,
            'missing_count': missing_count,
            'value_counts': value_counts,
            'frequencies': frequencies,
            'top_categories': top_categories
        }
        
    except Exception as e:
        return {'error': str(e)}

def recode_categorical_value(df, column_name, old_value, new_value):
    """
    Recode categorical values
    Args:
        df: pandas DataFrame
        column_name: Name of the column
        old_value: Value to replace
        new_value: New value
    Returns:
        pandas DataFrame: DataFrame with recoded values
    """
    try:
        df_copy = df.copy()
        df_copy[column_name] = df_copy[column_name].replace(old_value, new_value)
        return df_copy
        
    except Exception as e:
        raise Exception(f"Erreur lors du recodage: {str(e)}")

def discretize_variable(df, column_name, method, **kwargs):
    """
    Discretize a numeric variable
    Args:
        df: pandas DataFrame
        column_name: Name of the numeric column
        method: Discretization method
        **kwargs: Additional parameters
    Returns:
        tuple: (discretized_series, bins_info)
    """
    try:
        if column_name not in df.columns:
            raise ValueError(f"Colonne '{column_name}' introuvable")
        
        series = df[column_name].dropna()
        
        if method == "equal_width":
            n_bins = kwargs.get('n_bins', 5)
            discretized, bins = pd.cut(series, bins=n_bins, retbins=True)
            bins_info = {
                'method': 'equal_width',
                'n_bins': n_bins,
                'bins': bins.tolist(),
                'labels': [f"[{bins[i]:.2f}, {bins[i+1]:.2f})" for i in range(len(bins)-1)]
            }
            
        elif method == "equal_freq":
            n_bins = kwargs.get('n_bins', 5)
            discretized, bins = pd.qcut(series, q=n_bins, retbins=True, duplicates='drop')
            bins_info = {
                'method': 'equal_freq',
                'n_bins': n_bins,
                'bins': bins.tolist(),
                'labels': [f"[{bins[i]:.2f}, {bins[i+1]:.2f})" for i in range(len(bins)-1)]
            }
            
        elif method == "quantile":
            quantiles_str = kwargs.get('quantiles', '0.25,0.5,0.75')
            quantiles = [float(q.strip()) for q in quantiles_str.split(',')]
            quantiles = [0] + sorted(quantiles) + [1]
            quantiles = list(dict.fromkeys(quantiles))  # Remove duplicates
            
            bins = series.quantile(quantiles).tolist()
            discretized = pd.cut(series, bins=bins, include_lowest=True)
            bins_info = {
                'method': 'quantile',
                'quantiles': quantiles,
                'bins': bins,
                'labels': [f"[{bins[i]:.2f}, {bins[i+1]:.2f})" for i in range(len(bins)-1)]
            }

        elif method == "semi_auto":
            n_classes = kwargs.get('n_bins', 4)
            # Appliquer la méthode de Jenks
            jenks = mapclassify.NaturalBreaks(y=series, k=n_classes)
            discretized = pd.cut(series, bins=jenks.bins, include_lowest=True)
            bins_info = {
                'method': 'semi_auto',
                'n_classes': n_classes,
                'bins': jenks.bins.tolist(),
                #'jenks_labels': jenks.labels
            }
            
        elif method == "manual":
            breaks_str = kwargs.get('breaks', '')
            if not breaks_str:
                raise ValueError("Seuils manuels requis")
            
            breaks = [float(b.strip()) for b in breaks_str.split(',')]
            breaks = [series.min()] + sorted(breaks) + [series.max()]
            breaks = list(dict.fromkeys(breaks))  # Remove duplicates
            
            discretized = pd.cut(series, bins=breaks, include_lowest=True)
            bins_info = {
                'method': 'manual',
                'bins': breaks,
                'labels': [f"[{breaks[i]:.2f}, {breaks[i+1]:.2f})" for i in range(len(breaks)-1)]
            }
            
        else:
            raise ValueError(f"Méthode '{method}' non supportée")
        
        return discretized, bins_info
        
    except Exception as e:
        raise Exception(f"Erreur lors de la discrétisation: {str(e)}")

def get_available_imputation_methods(column_type):
    """
    Get available imputation methods based on column type
    
    Args:
        column_type: Type of column ('numeric' or 'categorical')
        
    Returns:
        dict: Available methods with labels
    """
    if column_type == 'numeric':
        return {
            "mean": "Moyenne",
            "median": "Médiane", 
            "mode": "Mode",
            "constant": "Valeur constante",
            "knn": "K-Nearest Neighbors"
        }
    else:  # categorical
        return {
            "mode": "Mode",
            "constant": "Valeur constante",
            "knn": "K-Nearest Neighbors"
        }

def process_df_missing(df, method, constant_value=None):
    """
    Process missing values globally
    
    Args:
        df: pandas DataFrame
        method: Imputation method
        constant_value: Constant value for constant method
        
    Returns:
        pandas DataFrame: DataFrame with imputed values
    """
    try:
        df_imputed = df.copy()
        
        if method == "mean":
            # Only for numeric columns
            numeric_cols = df_imputed.select_dtypes(include=[np.number]).columns
            for col in numeric_cols:
                if df_imputed[col].isnull().any():
                    df_imputed[col] = df_imputed[col].fillna(df_imputed[col].mean())
            
        elif method == "median":
            # Only for numeric columns
            numeric_cols = df_imputed.select_dtypes(include=[np.number]).columns
            for col in numeric_cols:
                if df_imputed[col].isnull().any():
                    df_imputed[col] = df_imputed[col].fillna(df_imputed[col].median())
            
        elif method == "mode":
            # For all columns
            for col in df_imputed.columns:
                if df_imputed[col].isnull().any():
                    mode_value = df_imputed[col].mode()
                    if len(mode_value) > 0:
                        df_imputed[col] = df_imputed[col].fillna(mode_value.iloc[0])
                    
        elif method == "constant":
            if constant_value is not None:
                df_imputed = df_imputed.fillna(constant_value)
            else:
                raise ValueError("Valeur constante requise")
                
        elif method == "knn":
            # Separate numeric and categorical columns
            numeric_cols = df_imputed.select_dtypes(include=[np.number]).columns
            categorical_cols = df_imputed.select_dtypes(include=['object', 'category']).columns
            
            # KNN for numeric columns
            if len(numeric_cols) > 0:
                numeric_data = df_imputed[numeric_cols]
                if numeric_data.isnull().any().any():
                    imputer = KNNImputer(n_neighbors=5)
                    df_imputed[numeric_cols] = imputer.fit_transform(numeric_data)
            
            # Mode for categorical columns
            for col in categorical_cols:
                if df_imputed[col].isnull().any():
                    mode_value = df_imputed[col].mode()
                    if len(mode_value) > 0:
                        df_imputed[col] = df_imputed[col].fillna(mode_value.iloc[0])
        
        else:
            raise ValueError(f"Méthode '{method}' non supportée")
        
        return df_imputed
        
    except Exception as e:
        raise Exception(f"Erreur lors de l'imputation globale: {str(e)}")

def process_column_missing(df, column_name, method, constant_value=None):
    """
    Process missing values for a specific column
    
    Args:
        df: pandas DataFrame
        column_name: Name of the column
        method: Imputation method
        constant_value: Constant value for constant method
        
    Returns:
        pandas DataFrame: DataFrame with imputed column
    """
    try:
        if column_name not in df.columns:
            raise ValueError(f"Colonne '{column_name}' introuvable")
        
        df_imputed = df.copy()
        series = df_imputed[column_name]
        
        # Skip if no missing values
        if not series.isnull().any():
            return df_imputed
        
        if method == "mean":
            if pd.api.types.is_numeric_dtype(series):
                df_imputed[column_name] = series.fillna(series.mean())
            else:
                raise ValueError("La moyenne ne peut être calculée que pour les colonnes numériques")
                
        elif method == "median":
            if pd.api.types.is_numeric_dtype(series):
                df_imputed[column_name] = series.fillna(series.median())
            else:
                raise ValueError("La médiane ne peut être calculée que pour les colonnes numériques")
                
        elif method == "mode":
            mode_value = series.mode()
            if len(mode_value) > 0:
                df_imputed[column_name] = series.fillna(mode_value.iloc[0])
            else:
                raise ValueError("Impossible de calculer le mode")
                
        elif method == "constant":
            if constant_value is not None:
                df_imputed[column_name] = series.fillna(constant_value)
            else:
                raise ValueError("Valeur constante requise")
                
        elif method == "knn":
            if pd.api.types.is_numeric_dtype(series):
                # Use other numeric columns for KNN
                numeric_cols = df_imputed.select_dtypes(include=[np.number]).columns.tolist()
                if len(numeric_cols) > 1:
                    numeric_data = df_imputed[numeric_cols]
                    imputer = KNNImputer(n_neighbors=5)
                    df_imputed[numeric_cols] = imputer.fit_transform(numeric_data)
                else:
                    # Fallback to mean if only one numeric column
                    df_imputed[column_name] = series.fillna(series.mean())
            else:
                # For categorical, use mode
                mode_value = series.mode()
                if len(mode_value) > 0:
                    df_imputed[column_name] = series.fillna(mode_value.iloc[0])
                    
        else:
            raise ValueError(f"Méthode '{method}' non supportée")
        
        return df_imputed

    except Exception as e:
        raise Exception(f"Erreur lors de l'imputation de la colonne: {str(e)}")

def export_dataframe(df, filename, format_type):
    """
    Export DataFrame to specified format
    
    Args:
        df: pandas DataFrame
        filename: Name of the file
        format_type: Export format
        
    Returns:
        bool: Success status
    """
    try:
        full_filename = f"{filename}.{format_type}"
        
        if format_type == "csv":
            df.to_csv(full_filename, index=False, encoding='utf-8')
            
        elif format_type == "xlsx":
            df.to_excel(full_filename, index=False)
            
        elif format_type == "json":
            df.to_json(full_filename, orient='records', indent=2)
            
        else:
            raise ValueError(f"Format '{format_type}' non supporté")
        
        return True
        
    except Exception as e:
        print(f"Erreur lors de l'export: {str(e)}")
        return False

def detect_outliers(df, column_name, method="iqr"):
    """
    Detect outliers in a numeric column
    
    Args:
        df: pandas DataFrame
        column_name: Name of the numeric column
        method: Outlier detection method ('iqr', 'zscore')
        
    Returns:
        pandas Series: Boolean series indicating outliers
    """
    try:
        if column_name not in df.columns:
            raise ValueError(f"Colonne '{column_name}' introuvable")
        
        series = df[column_name]
        
        if not pd.api.types.is_numeric_dtype(series):
            raise ValueError("La détection d'outliers ne fonctionne que pour les colonnes numériques")
        
        if method == "iqr":
            Q1 = series.quantile(0.25)
            Q3 = series.quantile(0.75)
            IQR = Q3 - Q1
            lower_bound = Q1 - 1.5 * IQR
            upper_bound = Q3 + 1.5 * IQR
            outliers = (series < lower_bound) | (series > upper_bound)
            
        elif method == "zscore":
            from scipy import stats
            z_scores = np.abs(stats.zscore(series.dropna()))
            outliers = pd.Series(False, index=series.index)
            outliers.loc[series.dropna().index] = z_scores > 3
            
        else:
            raise ValueError(f"Méthode '{method}' non supportée")
        
        return outliers
        
    except Exception as e:
        raise Exception(f"Erreur lors de la détection d'outliers: {str(e)}")

def normalize_data(df, columns, method="minmax"):
    """
    Normalize numeric data
    
    Args:
        df: pandas DataFrame
        columns: List of columns to normalize
        method: Normalization method ('minmax', 'zscore')
        
    Returns:
        pandas DataFrame: DataFrame with normalized columns
    """
    try:
        df_normalized = df.copy()
        
        for col in columns:
            if col not in df.columns:
                continue
                
            if not pd.api.types.is_numeric_dtype(df[col]):
                continue
            
            series = df[col]
            
            if method == "minmax":
                min_val = series.min()
                max_val = series.max()
                if max_val != min_val:
                    df_normalized[col] = (series - min_val) / (max_val - min_val)
                    
            elif method == "zscore":
                mean_val = series.mean()
                std_val = series.std()
                if std_val != 0:
                    df_normalized[col] = (series - mean_val) / std_val
                    
            else:
                raise ValueError(f"Méthode '{method}' non supportée")
        
        return df_normalized
        
    except Exception as e:
        raise Exception(f"Erreur lors de la normalisation: {str(e)}")

def encode_categorical(df, columns, method="label"):
    """
    Encode categorical variables
    
    Args:
        df: pandas DataFrame
        columns: List of categorical columns
        method: Encoding method ('label', 'onehot')
        
    Returns:
        tuple: (encoded_dataframe, encoders_dict)
    """
    try:
        df_encoded = df.copy()
        encoders = {}
        
        for col in columns:
            if col not in df.columns:
                continue
                
            if method == "label":
                le = LabelEncoder()
                df_encoded[col] = le.fit_transform(df[col].astype(str))
                encoders[col] = le
                
            elif method == "onehot":
                dummy_df = pd.get_dummies(df[col], prefix=col)
                df_encoded = pd.concat([df_encoded.drop(col, axis=1), dummy_df], axis=1)
                encoders[col] = dummy_df.columns.tolist()
                
            else:
                raise ValueError(f"Méthode '{method}' non supportée")
        
        return df_encoded, encoders
        
    except Exception as e:
        raise Exception(f"Erreur lors de l'encodage: {str(e)}")

def get_correlation_matrix(df, method="pearson"):
    """
    Calculate correlation matrix for numeric columns
    
    Args:
        df: pandas DataFrame
        method: Correlation method ('pearson', 'spearman', 'kendall')
        
    Returns:
        pandas DataFrame: Correlation matrix
    """
    try:
        numeric_cols = df.select_dtypes(include=[np.number]).columns
        
        if len(numeric_cols) < 2:
            raise ValueError("Au moins 2 colonnes numériques sont nécessaires")
        
        correlation_matrix = df[numeric_cols].corr(method=method)
        
        return correlation_matrix
        
    except Exception as e:
        raise Exception(f"Erreur lors du calcul de corrélation: {str(e)}")

def sample_data(df, n_samples=None, fraction=None, random_state=42):
    """
    Sample data from DataFrame
    
    Args:
        df: pandas DataFrame
        n_samples: Number of samples
        fraction: Fraction of data to sample
        random_state: Random state for reproducibility
        
    Returns:
        pandas DataFrame: Sampled DataFrame
    """
    try:
        if n_samples is not None:
            if n_samples > len(df):
                return df
            return df.sample(n=n_samples, random_state=random_state)
            
        elif fraction is not None:
            return df.sample(frac=fraction, random_state=random_state)
            
        else:
            raise ValueError("n_samples ou fraction doit être spécifié")
            
    except Exception as e:
        raise Exception(f"Erreur lors de l'échantillonnage: {str(e)}")

def validate_data_quality(df):
    """
    Validate data quality and provide recommendations
    
    Args:
        df: pandas DataFrame
        
    Returns:
        dict: Data quality report
    """
    try:
        quality_report = {
            'total_rows': len(df),
            'total_columns': len(df.columns),
            'missing_data': {},
            'duplicates': df.duplicated().sum(),
            'data_types': df.dtypes.astype(str).to_dict(),
            'recommendations': []
        }
        
        # Missing data analysis
        missing_counts = df.isnull().sum()
        missing_percentages = (missing_counts / len(df) * 100).round(2)
        
        for col in df.columns:
            if missing_counts[col] > 0:
                quality_report['missing_data'][col] = {
                    'count': int(missing_counts[col]),
                    'percentage': float(missing_percentages[col])
                }
        
        # Recommendations
        if quality_report['duplicates'] > 0:
            quality_report['recommendations'].append(
                f"Supprimer {quality_report['duplicates']} lignes dupliquées"
            )
        
        high_missing_cols = [col for col, info in quality_report['missing_data'].items() 
                           if info['percentage'] > 50]
        if high_missing_cols:
            quality_report['recommendations'].append(
                f"Considérer la suppression des colonnes avec >50% de valeurs manquantes: {', '.join(high_missing_cols)}"
            )
        
        # Check for constant columns
        constant_cols = [col for col in df.columns if df[col].nunique() <= 1]
        if constant_cols:
            quality_report['recommendations'].append(
                f"Considérer la suppression des colonnes constantes: {', '.join(constant_cols)}"
            )
        
        return quality_report
        
    except Exception as e:
        return {'error': str(e)}