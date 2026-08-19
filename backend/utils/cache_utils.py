"""
Cache utilities for DATA Management App
"""

import uuid
import pandas as pd
from config.config_app import cache

def generate_session_id():
    """Generate unique session ID for data storage"""
    return str(uuid.uuid4())

def store_dataframe_in_cache(df, data_type, session_id):
    """
    Store DataFrame in server-side cache
    Args:
        df: pandas DataFrame to store
        data_type: Type identifier (e.g., 'raw_data', 'processed_data', 'df_summary')
        session_id: Unique session identifier 
    Returns:
        bool: Success status
    """
    try:
        if df is None:
            return False
        cache_key = f"{data_type}_{session_id}"
        # Set timeout to 1 hour (3600 seconds)
        success = cache.set(cache_key, df, timeout=3600)
        if success:
            print(f"✅ Données stockées en cache: {cache_key}")
        else:
            print(f"❌ Échec du stockage en cache: {cache_key}")
        return success
    except Exception as e:
        print(f"❌ Erreur lors du stockage en cache: {e}")
        return False

def get_dataframe_from_cache(data_type, session_id):
    """
    Retrieve DataFrame from server-side cache
    
    Args:
        data_type: Type identifier (e.g., 'raw_data', 'processed_data', 'df_summary')
        session_id: Unique session identifier
        
    Returns:
        pandas DataFrame or dict: Retrieved data, or None if not found
    """
    try:
        if not session_id:
            print("❌ Session ID manquant")
            return None
            
        cache_key = f"{data_type}_{session_id}"
        data = cache.get(cache_key)
        
        if data is not None:
            # print(f"✅ Données récupérées du cache: {cache_key}")
            return data
        else:
            print(f"⚠️ Aucune donnée trouvée en cache: {cache_key}")
            return None
            
    except Exception as e:
        print(f"❌ Erreur lors de la récupération du cache: {e}")
        return None

def delete_from_cache(data_type, session_id):
    """
    Delete data from cache
    
    Args:
        data_type: Type identifier
        session_id: Unique session identifier
        
    Returns:
        bool: Success status
    """
    try:
        cache_key = f"{data_type}_{session_id}"
        success = cache.delete(cache_key)
        
        # if success:
        #     print(f"✅ Données supprimées du cache: {cache_key}")
        # else:
        #     print(f"⚠️ Aucune donnée à supprimer: {cache_key}")
            
        return success
        
    except Exception as e:
        print(f"❌ Erreur lors de la suppression du cache: {e}")
        return False

def clear_session_cache(session_id):
    """
    Clear all cache entries for a specific session
    
    Args:
        session_id: Unique session identifier
        
    Returns:
        bool: Success status
    """
    try:
        # Liste des types de données couramment utilisés
        data_types = [
            'raw_data', 'processed_data', 'df_summary',
            'analysis_results', 'model_results', 'plots_cache'
        ]
        
        success_count = 0
        for data_type in data_types:
            if delete_from_cache(data_type, session_id):
                success_count += 1
        
        print(f"✅ {success_count} entrées supprimées du cache pour la session: {session_id}")
        return success_count > 0
        
    except Exception as e:
        print(f"❌ Erreur lors du nettoyage du cache de session: {e}")
        return False

def get_cache_info(session_id):
    """
    Get information about cached data for a session
    
    Args:
        session_id: Unique session identifier
        
    Returns:
        dict: Cache information
    """
    try:
        cache_info = {
            'session_id': session_id,
            'cached_items': [],
            'total_items': 0
        }
        
        # Liste des types de données couramment utilisés
        data_types = [
            'raw_data', 'processed_data', 'df_summary',
            'analysis_results', 'model_results', 'plots_cache'
        ]
        
        for data_type in data_types:
            cache_key = f"{data_type}_{session_id}"
            data = cache.get(cache_key)
            
            if data is not None:
                item_info = {
                    'type': data_type,
                    'key': cache_key,
                    'data_type': type(data).__name__
                }
                
                # Ajout d'informations spécifiques selon le type
                if isinstance(data, pd.DataFrame):
                    item_info['shape'] = data.shape
                    item_info['memory_usage'] = f"{data.memory_usage(deep=True).sum() / 1024:.2f} KB"
                elif isinstance(data, dict):
                    item_info['keys'] = list(data.keys())
                    item_info['size'] = len(data)
                
                cache_info['cached_items'].append(item_info)
                cache_info['total_items'] += 1
        
        return cache_info
        
    except Exception as e:
        print(f"❌ Erreur lors de la récupération des informations de cache: {e}")
        return {'error': str(e)}

def store_analysis_results(results, analysis_type, session_id):
    """
    Store analysis results in cache
    
    Args:
        results: Analysis results (dict, DataFrame, etc.)
        analysis_type: Type of analysis (e.g., 'univariate', 'bivariate', 'correlation')
        session_id: Unique session identifier
        
    Returns:
        bool: Success status
    """
    try:
        cache_key = f"analysis_{analysis_type}_{session_id}"
        success = cache.set(cache_key, results, timeout=3600)
        
        # if success:
        #     print(f"✅ Résultats d'analyse stockés: {cache_key}")
        # else:
        #     print(f"❌ Échec du stockage des résultats: {cache_key}")
            
        return success
        
    except Exception as e:
        print(f"❌ Erreur lors du stockage des résultats: {e}")
        return False

def get_analysis_results(analysis_type, session_id):
    """
    Retrieve analysis results from cache
    
    Args:
        analysis_type: Type of analysis
        session_id: Unique session identifier
        
    Returns:
        Analysis results or None if not found
    """
    try:
        cache_key = f"analysis_{analysis_type}_{session_id}"
        results = cache.get(cache_key)
        
        # if results is not None:
        #     print(f"✅ Résultats d'analyse récupérés: {cache_key}")
        # else:
        #     print(f"⚠️ Aucun résultat d'analyse trouvé: {cache_key}")
            
        return results
        
    except Exception as e:
        print(f"❌ Erreur lors de la récupération des résultats: {e}")
        return None

def store_plot_cache(plot_data, plot_type, session_id):
    """
    Store plot data in cache for better performance
    
    Args:
        plot_data: Plot figure or data
        plot_type: Type of plot (e.g., 'histogram', 'scatter', 'boxplot')
        session_id: Unique session identifier
        
    Returns:
        bool: Success status
    """
    try:
        cache_key = f"plot_{plot_type}_{session_id}"
        success = cache.set(cache_key, plot_data, timeout=1800)  # 30 minutes for plots
        
        # if success:
        #     print(f"✅ Graphique mis en cache: {cache_key}")
        # else:
        #     print(f"❌ Échec de la mise en cache du graphique: {cache_key}")
            
        return success
        
    except Exception as e:
        print(f"❌ Erreur lors de la mise en cache du graphique: {e}")
        return False

def get_plot_cache(plot_type, session_id):
    """
    Retrieve plot data from cache
    
    Args:
        plot_type: Type of plot
        session_id: Unique session identifier
        
    Returns:
        Plot data or None if not found
    """
    try:
        cache_key = f"plot_{plot_type}_{session_id}"
        plot_data = cache.get(cache_key)
        
        # if plot_data is not None:
        #     print(f"✅ Graphique récupéré du cache: {cache_key}")
        # else:
        #     print(f"⚠️ Aucun graphique en cache: {cache_key}")
            
        return plot_data
        
    except Exception as e:
        print(f"❌ Erreur lors de la récupération du graphique: {e}")
        return None

def update_dataframe_in_cache(df, data_type, session_id, backup=True):
    """
    Update DataFrame in cache with optional backup
    
    Args:
        df: Updated DataFrame
        data_type: Type identifier
        session_id: Unique session identifier
        backup: Whether to create backup of previous version
        
    Returns:
        bool: Success status
    """
    try:
        # Create backup if requested
        if backup:
            current_df = get_dataframe_from_cache(data_type, session_id)
            if current_df is not None:
                backup_key = f"{data_type}_backup_{session_id}"
                cache.set(backup_key, current_df, timeout=1800)  # 30 minutes backup
                print(f"📦 Backup créé: {backup_key}")
        
        # Store updated DataFrame
        success = store_dataframe_in_cache(df, data_type, session_id)
        
        if success:
            print(f"🔄 DataFrame mis à jour en cache: {data_type}_{session_id}")
        
        return success
        
    except Exception as e:
        print(f"❌ Erreur lors de la mise à jour du cache: {e}")
        return False

def restore_dataframe_backup(data_type, session_id):
    """
    Restore DataFrame from backup
    
    Args:
        data_type: Type identifier
        session_id: Unique session identifier
        
    Returns:
        bool: Success status
    """
    try:
        backup_key = f"{data_type}_backup_{session_id}"
        backup_df = cache.get(backup_key)
        
        if backup_df is not None:
            success = store_dataframe_in_cache(backup_df, data_type, session_id)
            if success:
                print(f"♻️ DataFrame restauré depuis le backup: {data_type}_{session_id}")
                return True
        else:
            print(f"⚠️ Aucun backup trouvé: {backup_key}")
            
        return False
        
    except Exception as e:
        print(f"❌ Erreur lors de la restauration: {e}")
        return False

def get_cache_statistics():
    """
    Get general cache statistics (if supported by cache backend)
    
    Returns:
        dict: Cache statistics
    """
    try:
        # Cette fonction dépend du backend de cache utilisé
        # Pour Flask-Caching avec SimpleCache, les statistiques sont limitées
        stats = {
            'cache_type': 'Flask-Caching',
            'status': 'active',
            'message': 'Cache opérationnel'
        }
        
        # Tentative d'accès aux métriques si disponibles
        try:
            # Test de fonctionnement du cache
            test_key = 'cache_test'
            test_value = 'test_value'
            
            cache.set(test_key, test_value, timeout=1)
            retrieved_value = cache.get(test_key)
            cache.delete(test_key)
            
            if retrieved_value == test_value:
                stats['health_check'] = 'OK'
            else:
                stats['health_check'] = 'FAILED'
                
        except Exception as e:
            stats['health_check'] = f'ERROR: {str(e)}'
        
        return stats
        
    except Exception as e:
        return {
            'cache_type': 'Unknown',
            'status': 'error',
            'error': str(e)
        }