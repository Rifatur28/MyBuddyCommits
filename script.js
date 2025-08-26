
        $(document).ready(function() {
            // State management
            const state = {
                public: {
                    currentRepo: null,
                    allBranches: []
                },
                private: {
                    currentRepo: null,
                    allBranches: [],
                    accessToken: ''
                }
            };
            
            let currentMode = 'public';
            
            // Tab switching
            $('.holo-tab').on('click', function() {
                const mode = $(this).data('mode');
                
                // Update active tab
                $('.holo-tab').removeClass('active');
                $(this).addClass('active');
                
                // Update content visibility
                if (mode === 'public') {
                    $('#public-content').show();
                    $('#private-content').hide();
                } else {
                    $('#public-content').hide();
                    $('#private-content').show();
                }
                
                currentMode = mode;
                
                // Update mode indicator
                const $indicator = $('#modeIndicator');
                if (currentMode === 'public') {
                    $indicator.removeClass('private').addClass('public')
                           .html('<i class="bi bi-globe"></i><span>Public Mode</span>');
                } else {
                    $indicator.removeClass('public').addClass('private')
                           .html('<i class="bi bi-shield-lock"></i><span>Private Mode</span>');
                }
            });
            
            // Private token visibility toggle
            $('#privateTokenToggle').on('click', function() {
                const $input = $('#accessToken');
                const $icon = $(this);
                
                if ($input.attr('type') === 'password') {
                    $input.attr('type', 'text');
                    $icon.removeClass('bi-eye-slash').addClass('bi-eye');
                } else {
                    $input.attr('type', 'password');
                    $icon.removeClass('bi-eye').addClass('bi-eye-slash');
                }
            });
            
            // Update private auth status when token changes
            $('#accessToken').on('input', function() {
                const token = $(this).val().trim();
                const $status = $('#privateAuthStatus');
                
                if (token) {
                    $status.removeClass('unauthenticated').addClass('authenticated');
                    $status.html('<i class="bi bi-check-circle"></i> Token Provided');
                    state.private.accessToken = token;
                } else {
                    $status.removeClass('authenticated').addClass('unauthenticated');
                    $status.html('<i class="bi bi-x-circle"></i> Not Authenticated');
                    state.private.accessToken = '';
                }
            });
            
            // Public form submission
            $('#publicRepoForm').on('submit', function(e) {
                e.preventDefault();
                const owner = $('#publicRepoOwner').val().trim();
                const name = $('#publicRepoName').val().trim();
                
                if (owner && name) {
                    loadRepository('public', owner, name);
                }
            });
            
            // Private form submission
            $('#privateRepoForm').on('submit', function(e) {
                e.preventDefault();
                const owner = $('#privateRepoOwner').val().trim();
                const name = $('#privateRepoName').val().trim();
                const token = $('#accessToken').val().trim();
                
                if (owner && name) {
                    state.private.accessToken = token;
                    loadRepository('private', owner, name);
                }
            });
            
            // Branch selection handlers
            $('#publicBranchSelect').on('change', function() {
                const branch = $(this).val();
                if (branch && state.public.currentRepo) {
                    loadCommits('public', state.public.currentRepo.owner, state.public.currentRepo.name, branch);
                }
            });
            
            $('#privateBranchSelect').on('change', function() {
                const branch = $(this).val();
                if (branch && state.private.currentRepo) {
                    loadCommits('private', state.private.currentRepo.owner, state.private.currentRepo.name, branch);
                }
            });
            
            // Get AJAX headers with authentication
            function getHeaders(mode) {
                const headers = {
                    'Accept': 'application/vnd.github.v3+json'
                };
                
                if (mode === 'private' && state.private.accessToken) {
                    headers['Authorization'] = `token ${state.private.accessToken}`;
                }
                
                return headers;
            }
            
            // Load repository information
            function loadRepository(mode, owner, name) {
                showLoading(mode, true);
                hideError();
                
                state[mode].currentRepo = { owner, name };
                
                // Get repository info
                $.ajax({
                    url: `https://api.github.com/repos/${owner}/${name}`,
                    method: 'GET',
                    headers: getHeaders(mode),
                    success: function(repoData) {
                        // Update repository info
                        $(`#${mode}RepoFullName`).text(repoData.full_name);
                        
                        if (mode === 'public') {
                            $(`#${mode}LastUpdated`).text(new Date(repoData.updated_at).toLocaleDateString());
                        } else {
                            $(`#${mode}RepoVisibility`).html(repoData.private ? 
                                '<span class="holo-badge private"><i class="bi bi-lock-fill"></i> Private</span>' : 
                                '<span class="holo-badge public"><i class="bi bi-globe"></i> Public</span>');
                        }
                        
                        // Get branches
                        $.ajax({
                            url: `https://api.github.com/repos/${owner}/${name}/branches`,
                            method: 'GET',
                            headers: getHeaders(mode),
                            success: function(branchesData) {
                                state[mode].allBranches = branchesData;
                                populateBranches(mode, branchesData);
                                
                                // Show repository info section
                                $(`#${mode}RepoInfo`).fadeIn();
                                
                                // Auto-select default branch
                                const defaultBranch = repoData.default_branch;
                                if (defaultBranch) {
                                    $(`#${mode}BranchSelect`).val(defaultBranch);
                                    loadCommits(mode, owner, name, defaultBranch);
                                }
                            },
                            error: function(xhr) {
                                if (mode === 'private' && (xhr.status === 401 || xhr.status === 403)) {
                                    showError('Authentication required. Please provide a valid Personal Access Token with "repo" scope.');
                                } else {
                                    showError('Failed to fetch repository branches.');
                                }
                            },
                            complete: function() {
                                showLoading(mode, false);
                            }
                        });
                    },
                    error: function(xhr) {
                        let errorMsg = 'Failed to fetch repository information.';
                        
                        if (mode === 'private' && (xhr.status === 401 || xhr.status === 403)) {
                            if (state.private.accessToken) {
                                errorMsg = 'Invalid Personal Access Token. Please check your token and ensure it has "repo" scope.';
                            } else {
                                errorMsg = 'This is a private repository. Please provide a Personal Access Token to access it.';
                            }
                        } else if (xhr.status === 404) {
                            errorMsg = 'Repository not found. Please check the owner and name.';
                        } else if (xhr.status === 409) {
                            errorMsg = 'Git Repository is empty.';
                        }
                        
                        showError(errorMsg);
                        showLoading(mode, false);
                    }
                });
            }
            
            // Populate branches dropdown
            function populateBranches(mode, branches) {
                const $select = $(`#${mode}BranchSelect`);
                $select.empty().append('<option value="">Select a branch...</option>');
                
                branches.forEach(branch => {
                    $select.append(`<option value="${branch.name}">${branch.name}</option>`);
                });
            }
            
            // Load commits for a specific branch
            function loadCommits(mode, owner, name, branch) {
                showLoading(mode, true);
                hideError();
                
                $.ajax({
                    url: `https://api.github.com/repos/${owner}/${name}/commits`,
                    method: 'GET',
                    headers: getHeaders(mode),
                    data: {
                        sha: branch,
                        per_page: 50
                    },
                    success: function(commitsData) {
                        displayCommits(mode, commitsData);
                        $(`#${mode}CurrentBranch`).text(branch);
                        $(`#${mode}TotalCommits`).text(commitsData.length);
                    },
                    error: function(xhr) {
                        let errorMsg = 'Failed to fetch commits.';
                        
                        if (mode === 'private' && (xhr.status === 401 || xhr.status === 403)) {
                            errorMsg = 'Authentication required. Please provide a valid Personal Access Token.';
                        } else if (xhr.status === 409) {
                            errorMsg = 'Git Repository is empty.';
                        }
                        
                        showError(errorMsg);
                        $(`#${mode}CommitsContainer`).html('<div class="no-commits"><i class="bi bi-exclamation-circle display-1"></i><p class="mt-3">No commits found for this branch.</p></div>');
                    },
                    complete: function() {
                        showLoading(mode, false);
                    }
                });
            }
            
            // Display commits in a table
            function displayCommits(mode, commits) {
                if (commits.length === 0) {
                    $(`#${mode}CommitsContainer`).html('<div class="no-commits"><i class="bi bi-inbox display-1"></i><p class="mt-3">No commits found for this branch.</p></div>');
                    return;
                }
                
                let html = `
                    <div class="table-responsive">
                        <table class="holo-table w-100">
                            <thead>
                                <tr>
                                    <th>Commit</th>
                                    <th>Author</th>
                                    <th>Date</th>
                                    <th>SHA</th>
                                </tr>
                            </thead>
                            <tbody>
                `;
                
                commits.forEach(commit => {
                    const author = commit.author || commit.commit.author;
                    const commitMessage = commit.commit.message.split('\n')[0];
                    const date = new Date(commit.commit.author.date).toLocaleString();
                    
                    html += `
                        <tr>
                            <td>
                                <div class="commit-message">${escapeHtml(commitMessage)}</div>
                                ${commit.commit.message.includes('\n') ? 
                                    `<small class="text-secondary">+${commit.commit.message.split('\n').length - 1} lines</small>` : ''}
                            </td>
                            <td>
                                <div class="d-flex align-items-center gap-3">
                                    ${author.avatar_url ? 
                                        `<img src="${author.avatar_url}" alt="${author.login}" class="commit-avatar">` : 
                                        '<div class="commit-avatar bg-secondary d-flex align-items-center justify-content-center"><i class="bi bi-person"></i></div>'}
                                    <div>
                                        <div class="fw-semibold">${author.login || author.name}</div>
                                        ${author.login ? `<small class="text-secondary">@${author.login}</small>` : ''}
                                    </div>
                                </div>
                            </td>
                            <td>
                                <small class="text-secondary">${date}</small>
                            </td>
                            <td>
                                <code class="commit-sha">${commit.sha.substring(0, 7)}</code>
                                <a href="${commit.html_url}" target="_blank" class="ms-2 text-decoration-none" style="color: var(--accent);">
                                    <i class="bi bi-box-arrow-up-right"></i>
                                </a>
                            </td>
                        </tr>
                    `;
                });
                
                html += '</tbody></table></div>';
                $(`#${mode}CommitsContainer`).html(html);
            }
            
            // Utility functions
            function showLoading(mode, show) {
                const $form = mode === 'public' ? $('#publicRepoForm') : $('#privateRepoForm');
                const $button = $form.find('button[type="submit"]');
                const $spinner = $button.find('.loading');
                
                if (show) {
                    $spinner.addClass('active');
                    $button.prop('disabled', true);
                } else {
                    $spinner.removeClass('active');
                    $button.prop('disabled', false);
                }
            }
            
            function showError(message) {
                $('#errorMessage').text(message);
                $('#errorAlert').fadeIn();
                setTimeout(() => {
                    $('#errorAlert').fadeOut();
                }, 8000);
            }
            
            function hideError() {
                $('#errorAlert').hide();
            }
            
            function escapeHtml(text) {
                const map = {
                    '&': '&amp;',
                    '<': '&lt;',
                    '>': '&gt;',
                    '"': '&quot;',
                    "'": '&#039;'
                };
                return text.replace(/[&<>"']/g, m => map[m]);
            }
            
            // Initialize with examples for public tab
            $('#publicRepoOwner').val('facebook');
            $('#publicRepoName').val('react');
        });
